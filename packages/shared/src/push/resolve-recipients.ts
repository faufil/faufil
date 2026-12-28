// The recipient-resolution layer: "who cares about this event" is semantic
// per `code`, not readable from the log target, so one resolver per `code`. **The resolver
// set IS the allowlist** (opt-in by construction). The actor is excluded from their own
// Notifications, unless the entry is a fact rather than a gesture.
import { and, assets, assignments, db, eq, isNull, messages, poiAssignments } from '@faufil/db'
import type { AlertCause, LogEntryEventCode, NotifiedLogCode } from '@faufil/domain'

import { alertRecipients } from '../alert-responders'

// The fields of a `system` log entry the resolvers and payload need, as `logSystemEvent`
// emits them on `push-source.ts`.
export interface DispatchLogEntry {
	id: string
	operationId: string
	authorId: string | null // Null for an arrival a Tracker reading detected
	code: LogEntryEventCode
	level: string
	targetType: string | null
	targetId: string | null
	// Set for an arrival the position detected: the author is notified too.
	notifyAuthor?: boolean
	// The Alerte an `ALERT_*` entry stands for, when the writer knew it.
	alertId?: string
	// Its cause, which picks the notification's family.
	alertCause?: AlertCause
	// A destination given on leaving the previous point.
	autoAdvance?: boolean
}

type RecipientResolver = (entry: DispatchLogEntry) => Promise<string[]>

// An Asset's **current crew** — every User with a live Assignment to it, at dispatch time.
async function crewOfAsset(assetId: string): Promise<string[]> {
	const rows = await db
		.select({ userId: assignments.userId })
		.from(assignments)
		.where(and(eq(assignments.assetId, assetId), isNull(assignments.endedAt)))
	// `assignments.userId` is nullable since account deletion anonymizes the
	// row rather than deleting it. An anonymized assignment has nobody left to notify.
	return rows.map((row) => row.userId).filter((userId): userId is string => userId !== null)
}

// Events whose log target IS the Asset (User↔Asset assignment, an imposed status change, a
// team move) → that Asset's current crew.
async function resolveAssetCrew(entry: DispatchLogEntry): Promise<string[]> {
	if (entry.targetType !== 'asset' || !entry.targetId) return []
	return crewOfAsset(entry.targetId)
}

// A Tournée gesture targets the Moyen; the crew is told only when the
// author isn't one of them (a teammate editing the shared Tournée is still their own gesture).
async function resolveTourCrew(entry: DispatchLogEntry): Promise<string[]> {
	const crew = await resolveAssetCrew(entry)
	return entry.authorId !== null && crew.includes(entry.authorId) ? [] : crew
}

// POI Assignment events (dispatch / recall) target the `poiAssignment` row, not the
// Asset, so we resolve the row → its `assetId` → that Asset's current crew (derived from the
// assignment state at instant t, never read off the log target). The row still exists on a
// recall (it's ended, not deleted), so the recall reaches the crew that was aboard.
async function resolvePoiAssignmentCrew(entry: DispatchLogEntry): Promise<string[]> {
	if (entry.targetType !== 'poiAssignment' || !entry.targetId) return []
	const [row] = await db
		.select({ assetId: poiAssignments.assetId, arrivedAt: poiAssignments.arrivedAt })
		.from(poiAssignments)
		.where(eq(poiAssignments.id, entry.targetId))
	if (!row) return []
	// The recall an arrival logs next to it pushes nothing: the arrival does.
	if (entry.code === 'POI_ASSIGNMENT_UNASSIGNED' && row.arrivedAt) return []
	return crewOfAsset(row.assetId)
}

// A descending Message's log target is the Message row itself
// (`targetType: 'message'`), not an Asset, so its crew has to be resolved
// through the Message's own target: one Asset, every Asset of a Team, of an
// Organization, or of the whole Operation. Ascending messages (UPSTREAM_MESSAGE_SENT)
// have no resolver — the PC reads its inbox directly, not from a push.
async function resolveMessageCrew(entry: DispatchLogEntry): Promise<string[]> {
	if (entry.targetType !== 'message' || !entry.targetId) return []
	const [message] = await db.select().from(messages).where(eq(messages.id, entry.targetId))
	if (!message) return []

	let targetAssets: string[]
	if (message.targetType === 'asset' && message.targetAssetId) {
		targetAssets = [message.targetAssetId]
	} else if (message.targetType === 'team' && message.targetTeamId) {
		const rows = await db
			.select({ id: assets.id })
			.from(assets)
			.where(eq(assets.teamId, message.targetTeamId))
		targetAssets = rows.map((row) => row.id)
	} else if (message.targetType === 'organization' && message.targetOrganizationId) {
		const rows = await db
			.select({ id: assets.id })
			.from(assets)
			.where(
				and(
					eq(assets.operationId, message.operationId),
					eq(assets.organizationId, message.targetOrganizationId),
				),
			)
		targetAssets = rows.map((row) => row.id)
	} else {
		const rows = await db
			.select({ id: assets.id })
			.from(assets)
			.where(eq(assets.operationId, message.operationId))
		targetAssets = rows.map((row) => row.id)
	}

	const crews = await Promise.all(targetAssets.map((assetId) => crewOfAsset(assetId)))
	return crews.flat()
}

// The allowlist — the resolver SET is what opts a `code` into Notifications. Every
// entry here targets the concerned Moyen's current crew; the actor is excluded downstream.
// Keyed by the domain's list, so a code cannot notify without a family.
const RESOLVERS: Record<NotifiedLogCode, RecipientResolver> = {
	// User↔Asset assignment.
	ASSIGNMENT_CHANGED: resolveAssetCrew,
	// PC dispatch to a POI and its recall.
	POI_ASSIGNMENT_CREATED: resolvePoiAssignmentCrew,
	POI_ASSIGNMENT_UNASSIGNED: resolvePoiAssignmentCrew,
	// Arrival at the destination.
	POI_ASSIGNMENT_ARRIVED: resolvePoiAssignmentCrew,
	// An imposed status change (unavailable / out_of_service / recall). A self-service
	// change (actor = crew) reaches only the *rest* of the crew, the actor being excluded.
	ASSET_STATUS_CHANGED: resolveAssetCrew,
	// The Moyen moved between Teams.
	ASSET_TEAM_CHANGED: resolveAssetCrew,
	// « Tournée mise à jour » : the Moyen's crew, but only when the author
	// is not part of it (the crew's own gestures are not news to them).
	TOUR_UPDATED: resolveTourCrew,
	// A message the PC sent (once not wired into push at all:
	// the field previously only ever polled `useMessageNotifications`).
	MESSAGE_SENT: resolveMessageCrew,
	// The Alerte's Responsables (every Admin and Éditeur when none is
	// designated); the escalation widens the audience to every Admin and Éditeur plus them.
	ALERT_RAISED: (entry) => alertRecipients(entry.operationId, false),
	ALERT_ACKNOWLEDGED: (entry) => alertRecipients(entry.operationId, false),
	ALERT_CLOSED: (entry) => alertRecipients(entry.operationId, false),
	ALERT_ESCALATED: (entry) => alertRecipients(entry.operationId, true),
}

export async function resolveRecipients(entry: DispatchLogEntry): Promise<string[]> {
	const resolver = RESOLVERS[entry.code as NotifiedLogCode] as RecipientResolver | undefined
	if (!resolver) return []
	const recipients = await resolver(entry)
	const unique = [...new Set(recipients)]
	return entry.notifyAuthor ? unique : unique.filter((userId) => userId !== entry.authorId)
}
