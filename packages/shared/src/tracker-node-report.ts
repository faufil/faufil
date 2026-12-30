import { and, db, desc, eq, isNull, organizationTrackers, trackers } from '@faufil/db'
import type { ReportByNodeInput } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { getOrgRole, isInstanceManager } from './authorization'
import { insertAndPublishPosition } from './position-ingest'
import {
	type PauseInterval,
	isAssetPaused,
	resolveAssetPauseIntervals,
	wasCapturedDuringPause,
} from './position-report'

// A Moyen in Pause (CONTEXT.md, Pause) gets no position from a Tracker either,
// whatever door the reading comes through (secret or nodeId). The capture time decides,
// as for the phone: a reading captured before the Pause and received during
// it is kept, one captured during it is dropped without an error. A batch shares one
// Journal read per Moyen through the `cache`.
//
// The Journal entry that opens a Pause is written after the status change, not with it.
// A Moyen paused now with no open interval yet is in that gap, or was paused by a door
// that wrote no entry: its start is unknown, so every reading is dropped until the
// Journal catches up.
async function resolveTrackerPauseIntervals(assetId: string): Promise<PauseInterval[]> {
	const [intervals, pausedNow] = await Promise.all([
		resolveAssetPauseIntervals(assetId),
		isAssetPaused(assetId),
	])
	if (pausedNow && !intervals.some((interval) => interval.end === null)) {
		return [...intervals, { start: new Date(0), end: null }]
	}
	return intervals
}

// One Journal read per Moyen for a whole batch.
export type PauseCache = Map<string, Promise<PauseInterval[]>>

export async function wasTrackerReadingCapturedDuringPause(
	assetId: string,
	capturedAt: Date,
	cache: PauseCache = new Map(),
): Promise<boolean> {
	let intervals = cache.get(assetId)
	if (!intervals) {
		intervals = resolveTrackerPauseIntervals(assetId)
		cache.set(assetId, intervals)
	}
	return wasCapturedDuringPause(await intervals, capturedAt)
}

// A Meshtastic Position packet carries no GPS accuracy; substitute a coarse
// default so the not-null `positions.accuracy` is satisfied and the accuracy-weighted
// recompute treats a mesh fix as a moderate (not authoritative) source rather than a manual
// placement. A caller with a real precision can still pass `accuracy` explicitly.
const MESHTASTIC_DEFAULT_ACCURACY_METERS = 30

// Resolve a Meshtastic `nodeId` to its active binding, server-side (the LoRa device
// is radio-mute and never authenticates itself). `nodeId` is unique *per Organization*, so a
// bare id can match registries in several orgs; we disambiguate by the caller's authority:
// an Instance Manager (the public MQTT daemon) sees every org, an Admin/Éditeur only theirs.
// Among the candidates we keep those with an active binding: a `trackers` row carrying an
// `assetId` and not ended (an unbound device no longer feeds its former Moyen).
// `bind` keeps at most one such row per device. Exactly one must remain: zero → NOT_FOUND
// (unknown/unbound), several → CONFLICT (ambiguous), so an unknown node is rejected, not
// a 500.
type TrackerSession = Parameters<typeof isInstanceManager>[0]
export type ResolvedBinding = {
	orgTracker: typeof organizationTrackers.$inferSelect
	binding: typeof trackers.$inferSelect & { assetId: string }
}

export async function resolveNodeBinding(
	session: TrackerSession,
	nodeId: string,
): Promise<ResolvedBinding> {
	const instanceManager = await isInstanceManager(session)
	const candidates = await db
		.select()
		.from(organizationTrackers)
		// Meshtastic devices only; a Connector's device reports through its Connector.
		.where(and(eq(organizationTrackers.nodeId, nodeId), isNull(organizationTrackers.connectorId)))
	const resolved: ResolvedBinding[] = []
	for (const orgTracker of candidates) {
		if (!instanceManager) {
			const role = await getOrgRole(session, orgTracker.organizationId)
			if (role !== 'ADMIN' && role !== 'EDITOR') continue
		}
		const [binding] = await db
			.select()
			.from(trackers)
			.where(and(eq(trackers.organizationTrackerId, orgTracker.id), isNull(trackers.endedAt)))
			.orderBy(desc(trackers.createdAt))
			.limit(1)
		if (binding?.assetId) {
			resolved.push({ orgTracker, binding: { ...binding, assetId: binding.assetId } })
		}
	}

	if (resolved.length === 0) {
		throw new TRPCError({ code: 'NOT_FOUND', message: 'No active binding for this nodeId' })
	}
	if (resolved.length > 1) {
		throw new TRPCError({ code: 'CONFLICT', message: 'nodeId is ambiguous across organizations' })
	}
	return resolved[0]
}

// Apply one resolved node report: the SAME `positions` insert + MQTT publish +
// recompute path as `tracker.report`, plus the registry health-mirror refresh (health
// columns). A reading captured during a Pause is dropped whole, housekeeping included,
// like the secret path.
export async function applyNodeReport(
	{ orgTracker, binding }: ResolvedBinding,
	report: ReportByNodeInput,
	pauseCache?: PauseCache,
): Promise<void> {
	if (await wasTrackerReadingCapturedDuringPause(binding.assetId, report.capturedAt, pauseCache)) {
		return
	}
	const accuracy = report.accuracy ?? MESHTASTIC_DEFAULT_ACCURACY_METERS
	const now = new Date()
	await insertAndPublishPosition({
		operationId: binding.operationId,
		assetId: binding.assetId,
		userId: null,
		trackerId: binding.id,
		topicSegment: `tracker-${binding.id}`,
		reading: {
			lat: report.lat,
			lon: report.lon,
			accuracy,
			heading: report.heading ?? null,
			speed: report.speed ?? null,
			batteryLevel: report.batteryLevel ?? null,
			capturedAt: report.capturedAt,
		},
	})

	// Binding-row housekeeping (mirrors `tracker.report`): battery only overwrites when the
	// report carried one.
	await db
		.update(trackers)
		.set({ lastSeenAt: now, batteryLevel: report.batteryLevel ?? binding.batteryLevel })
		.where(eq(trackers.id, binding.id))

	// Registry health mirror, so "Mes balises" (T3) renders freshness/battery/
	// firmware without a join. Each field only overwrites when the report carried it.
	await db
		.update(organizationTrackers)
		.set({
			lastSeenAt: now,
			lastBatteryLevel: report.batteryLevel ?? orgTracker.lastBatteryLevel,
			lastFirmwareVersion: report.firmwareVersion ?? orgTracker.lastFirmwareVersion,
		})
		.where(eq(organizationTrackers.id, orgTracker.id))
}
