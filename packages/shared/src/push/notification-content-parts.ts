// One reader per kind of notification content (notification-content.ts picks one).
// Each reads the state now, not at the time of the push: an Alerte closed or a destination
// recalled since then is announced as such.
import {
	and,
	asc,
	assetStatusDefinitions,
	assets,
	assignments,
	db,
	desc,
	eq,
	gte,
	isNull,
	logEntries,
	lte,
	messageAttachments,
	messages,
	poiAssignments,
	pointsOfInterest,
	positions,
	soloOutings,
	tourStops,
	users,
} from '@faufil/db'
import { type NotificationContent, haversineDistanceMeters } from '@faufil/domain'

import { alertAsOfEntry } from '../alert-as-of-entry'
import { resolveDestinationName } from '../poi-assignment-arrival'
import { resolveAssignmentDestination } from '../poi-assignment-routing'
import { replyTargetFor } from './message-reply-target'

export interface ContentEntry {
	operationId: string
	authorId: string | null
	code: string
	targetType: string | null
	targetId: string | null
	createdAt: Date
}

type Point = { lat: number | null; lon: number | null }

// The person's position: their own last reading in this Operation, if recent enough to say
// « à 1,2 km de vous ». An older one would give a wrong distance, worse than none.
const RECENT_POSITION_MS = 30 * 60 * 1000

export async function readerPosition(operationId: string, userId: string, now = new Date()) {
	const [row] = await db
		.select({ lat: positions.lat, lon: positions.lon })
		.from(positions)
		.where(
			and(
				eq(positions.operationId, operationId),
				eq(positions.userId, userId),
				gte(positions.capturedAt, new Date(now.getTime() - RECENT_POSITION_MS)),
			),
		)
		.orderBy(desc(positions.capturedAt))
		.limit(1)
	return row ?? null
}

export function distanceBetween(from: Point | null, to: Point | null): number | null {
	if (from?.lat == null || from.lon == null || to?.lat == null || to.lon == null) return null
	return Math.round(
		haversineDistanceMeters({ lat: from.lat, lon: from.lon }, { lat: to.lat, lon: to.lon }),
	)
}

async function userName(userId: string | null): Promise<string | null> {
	if (!userId) return null
	const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId))
	return row?.name ?? null
}

async function assetNameOf(assetId: string | null): Promise<string> {
	if (!assetId) return ''
	const [row] = await db.select({ name: assets.name }).from(assets).where(eq(assets.id, assetId))
	return row?.name ?? ''
}

const ALERT_EVENTS = {
	ALERT_RAISED: 'raised',
	ALERT_ESCALATED: 'escalated',
	ALERT_ACKNOWLEDGED: 'acknowledged',
	ALERT_CLOSED: 'closed',
} as const

export async function alertContent(
	entry: ContentEntry,
	here: Point | null,
): Promise<NotificationContent | null> {
	const event = ALERT_EVENTS[entry.code as keyof typeof ALERT_EVENTS]
	const alert = event ? await alertAsOfEntry(entry) : null
	if (!event || !alert) return null
	const expectedAt =
		alert.cause === 'check_in_missed' && alert.soloOutingId
			? ((
					await db
						.select({ dueAt: soloOutings.nextCheckInDueAt })
						.from(soloOutings)
						.where(eq(soloOutings.id, alert.soloOutingId))
				)[0]?.dueAt.toISOString() ?? null)
			: null
	return {
		kind: 'alert',
		event,
		state: alert.state,
		cause: alert.cause,
		personName: await userName(alert.userId),
		assetName: await assetNameOf(alert.assetId),
		distanceMeters: distanceBetween(here, { lat: alert.lastLat, lon: alert.lastLon }),
		expectedAt,
		unhandledMinutes: alert.escalatedAt
			? Math.round((alert.escalatedAt.getTime() - alert.openedAt.getTime()) / 60_000)
			: null,
	}
}

export async function messageContent(
	entry: ContentEntry,
	_here: Point | null,
	userId: string,
): Promise<NotificationContent | null> {
	if (entry.targetType !== 'message' || !entry.targetId) return null
	const [message] = await db.select().from(messages).where(eq(messages.id, entry.targetId))
	if (!message) return null
	const attachments = await db
		.select({ mimeType: messageAttachments.mimeType })
		.from(messageAttachments)
		.where(and(eq(messageAttachments.messageId, message.id), isNull(messageAttachments.removedAt)))
	return {
		kind: 'message',
		authorName: await userName(message.authorId),
		urgent: message.urgent,
		text: message.text,
		attachments,
		reply: await replyTargetFor(message, userId),
	}
}

async function poiAssignmentOf(entry: ContentEntry) {
	if (entry.targetType !== 'poiAssignment' || !entry.targetId) return null
	const [row] = await db.select().from(poiAssignments).where(eq(poiAssignments.id, entry.targetId))
	return row ?? null
}

export async function destinationContent(
	entry: ContentEntry,
	here: Point | null,
): Promise<NotificationContent | null> {
	const row = await poiAssignmentOf(entry)
	if (!row) return null
	const removed =
		entry.code === 'POI_ASSIGNMENT_UNASSIGNED' || (row.endedAt !== null && row.arrivedAt === null)
	return {
		kind: 'destination',
		name: (await resolveDestinationName(row.poiId, row.targetAssetId)) ?? null,
		distanceMeters: removed ? null : distanceBetween(here, await resolveAssignmentDestination(row)),
		removed,
	}
}

// A Dépêche promoted from a Tournée writes its `TOUR_UPDATED` entry in the same transaction
// (tour-advance.ts): an entry on the Moyen within this window of the Dépêche's creation.
const PROMOTION_WINDOW_MS = 5_000

async function wasPromotedFromTour(row: typeof poiAssignments.$inferSelect): Promise<boolean> {
	const [entry] = await db
		.select({ id: logEntries.id })
		.from(logEntries)
		.where(
			and(
				eq(logEntries.code, 'TOUR_UPDATED'),
				eq(logEntries.targetId, row.assetId),
				gte(logEntries.createdAt, new Date(row.createdAt.getTime() - PROMOTION_WINDOW_MS)),
				lte(logEntries.createdAt, new Date(row.createdAt.getTime() + PROMOTION_WINDOW_MS)),
			),
		)
		.limit(1)
	return entry !== undefined
}

// The point after an arrival: the Dépêche already promoted since, else the first planned stop.
async function nextStopOf(row: typeof poiAssignments.$inferSelect) {
	const [promoted] = await db
		.select({ name: pointsOfInterest.name, lat: pointsOfInterest.lat, lon: pointsOfInterest.lon })
		.from(poiAssignments)
		.innerJoin(pointsOfInterest, eq(pointsOfInterest.id, poiAssignments.poiId))
		.where(and(eq(poiAssignments.assetId, row.assetId), isNull(poiAssignments.endedAt)))
	if (promoted) return promoted
	const [stop] = await db
		.select({ name: pointsOfInterest.name, lat: pointsOfInterest.lat, lon: pointsOfInterest.lon })
		.from(tourStops)
		.innerJoin(pointsOfInterest, eq(pointsOfInterest.id, tourStops.poiId))
		.where(eq(tourStops.assetId, row.assetId))
		.orderBy(asc(tourStops.rank))
		.limit(1)
	return stop ?? null
}

export async function arrivalContent(
	entry: ContentEntry,
	here: Point | null,
): Promise<NotificationContent | null> {
	const row = await poiAssignmentOf(entry)
	if (!row) return null
	const next = await nextStopOf(row)
	const from = here ?? (await resolveAssignmentDestination(row))
	const inTour = next !== null || (await wasPromotedFromTour(row))
	return {
		kind: 'arrival',
		name: (await resolveDestinationName(row.poiId, row.targetAssetId)) ?? null,
		tour: inTour
			? { next: next ? { name: next.name, distanceMeters: distanceBetween(from, next) } : null }
			: null,
	}
}

async function isCrewOf(assetId: string, userId: string | null): Promise<boolean> {
	if (!userId) return false
	const [row] = await db
		.select({ id: assignments.id })
		.from(assignments)
		.where(
			and(
				eq(assignments.assetId, assetId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
	return row !== undefined
}

export async function statusContent(entry: ContentEntry): Promise<NotificationContent | null> {
	if (entry.targetType !== 'asset' || !entry.targetId) return null
	const [row] = await db
		.select({ label: assetStatusDefinitions.label, code: assetStatusDefinitions.code })
		.from(assets)
		.innerJoin(assetStatusDefinitions, eq(assetStatusDefinitions.id, assets.statusId))
		.where(eq(assets.id, entry.targetId))
	if (!row) return null
	return {
		kind: 'status',
		status: row,
		changedBy: (await isCrewOf(entry.targetId, entry.authorId))
			? await userName(entry.authorId)
			: null,
	}
}

export async function assetContent(entry: ContentEntry): Promise<NotificationContent | null> {
	if (entry.targetType !== 'asset' || !entry.targetId) return null
	return { kind: 'asset', assetName: await assetNameOf(entry.targetId) }
}
