// The read model behind instanceAdmin.listTrackerFreshness, the Terrain page's « Trackers en
// service »: one row per Tracker with an active assignment (`assignments.endedAt IS NULL`) in an
// ACTIVE Operation, across the whole instance, with the freshest frame's timestamps, the
// receive-vs-capture lag and the server-computed tier. Split out of instance-admin.ts so that
// router stays a thin gate + wiring layer.
//
// Freshness is measured on `receivedAt` (server ingest), not `capturedAt` (device GPS time):
// "muet" means we've stopped *receiving* frames, however old the GPS fix inside the last one
// was. Thresholds live in the shared `tracker-freshness` module; the client only sees the
// resolved tier, so operators can't disagree on what "muet" means.
import {
	and,
	assets,
	assignments,
	db,
	desc,
	eq,
	gte,
	isNull,
	operations,
	organizations,
	positions,
	users,
} from '@faufil/db'
import { z } from 'zod'

import { profileImage } from './profile-image'
import { type FreshnessTier, freshnessTier, readTrackerFreshnessConfig } from './tracker-freshness'

// Muets-en-haut: the whole point of the list is to make silent Trackers jump out. Within a
// tier, oldest reception first (nulls, never received, sort as oldest), so the most stale is
// always at the very top.
const TIER_SORT_WEIGHT: Record<FreshnessTier, number> = { silent: 0, warning: 1, fresh: 2 }

export const trackerFreshnessInputSchema = z
	.object({
		organizationId: z.string().uuid().optional(),
		operationId: z.string().uuid().optional(),
	})
	.optional()

export const trackerFreshnessRowSchema = z.object({
	operationId: z.string(),
	operationName: z.string(),
	organizationId: z.string(),
	organizationName: z.string(),
	// The group header of the Terrain list shows the Organisation's logo, its tag as fallback.
	organizationTag: z.string(),
	organizationLogoUrl: z.string().nullable(),
	assetId: z.string(),
	assetName: z.string(),
	// Nullable by design (a user-less Tracker may come later): the read model keys on the
	// Tracker, not the User. Today a Tracker is always a User (positions.userId is NOT NULL),
	// but an Organization Tracker later may carry none: the freshness below depends only on
	// receivedAt/capturedAt, so a null user is a nameless row.
	userId: z.string().nullable(),
	trackerName: z.string().nullable(),
	trackerImage: z.string().nullable(),
	// Only for the page's search by name or e-mail: the list never shows it.
	trackerEmail: z.string().nullable(),
	lastReceivedAt: z.date().nullable(),
	lastCapturedAt: z.date().nullable(),
	// Last known position: the freshness map plots each Tracker here, muted ones included
	// (where the device dropped off). Null when the Tracker has an active assignment but never
	// reported a frame.
	lastLat: z.number().nullable(),
	lastLon: z.number().nullable(),
	lagSeconds: z.number().nullable(),
	tier: z.enum(['fresh', 'warning', 'silent']),
})

export type TrackerFreshnessRow = z.infer<typeof trackerFreshnessRowSchema>

export async function listTrackerFreshness(
	input: z.infer<typeof trackerFreshnessInputSchema>,
): Promise<TrackerFreshnessRow[]> {
	const { warningSeconds, silentSeconds, lookbackSeconds } = readTrackerFreshnessConfig()
	const nowMs = Date.now()

	// Latest frame per Tracker (operation+user+asset), by *receipt* order. DISTINCT ON keeps the
	// most recently received row per group, with that same frame's capturedAt, so the lag below
	// is that specific frame's, not a mix of two rows.
	//
	// Bounded to a lookback window, not a full-history scan on every 15 s poll: see
	// `positions_received_at_idx` (packages/db) and `FAUFIL_TRACKER_FRESHNESS_LOOKBACK_SECONDS`
	// (server-config.ts) for why this bound is safe. A Tracker silent for longer than the window
	// falls out of `latestByTracker` and the left join below resolves it to
	// `lastReceivedAt: null`, which `freshnessTier` already reads as `silent`.
	const latestByTracker = db
		.selectDistinctOn([positions.operationId, positions.userId, positions.assetId], {
			operationId: positions.operationId,
			userId: positions.userId,
			assetId: positions.assetId,
			lastReceivedAt: positions.receivedAt,
			lastCapturedAt: positions.capturedAt,
			lat: positions.lat,
			lon: positions.lon,
		})
		.from(positions)
		.where(gte(positions.receivedAt, new Date(nowMs - lookbackSeconds * 1000)))
		.orderBy(positions.operationId, positions.userId, positions.assetId, desc(positions.receivedAt))
		.as('latest_by_tracker')

	const rows = await db
		.select({
			operationId: operations.id,
			operationName: operations.name,
			organizationId: organizations.id,
			organizationName: organizations.name,
			organizationTag: organizations.tag,
			organizationLogoUrl: organizations.logoUrl,
			assetId: assets.id,
			assetName: assets.name,
			userId: assignments.userId,
			trackerName: users.name,
			trackerImage: users.image,
			trackerEmail: users.email,
			lastReceivedAt: latestByTracker.lastReceivedAt,
			lastCapturedAt: latestByTracker.lastCapturedAt,
			lastLat: latestByTracker.lat,
			lastLon: latestByTracker.lon,
		})
		.from(assignments)
		.innerJoin(
			operations,
			and(eq(operations.id, assignments.operationId), eq(operations.status, 'ACTIVE')),
		)
		.innerJoin(assets, eq(assets.id, assignments.assetId))
		.innerJoin(organizations, eq(organizations.id, assets.organizationId))
		// leftJoin (not inner) on users so a future user-less Tracker still appears: a nameless
		// row, not a dropped one.
		.leftJoin(users, eq(users.id, assignments.userId))
		.leftJoin(
			latestByTracker,
			and(
				eq(latestByTracker.operationId, assignments.operationId),
				eq(latestByTracker.userId, assignments.userId),
				eq(latestByTracker.assetId, assignments.assetId),
			),
		)
		.where(
			and(
				isNull(assignments.endedAt),
				input?.organizationId ? eq(assets.organizationId, input.organizationId) : undefined,
				input?.operationId ? eq(assignments.operationId, input.operationId) : undefined,
			),
		)

	const withTier = rows.map((row) => {
		const tier = freshnessTier(row.lastReceivedAt, nowMs, warningSeconds, silentSeconds)
		const lagSeconds =
			row.lastReceivedAt && row.lastCapturedAt
				? Math.max(0, (row.lastReceivedAt.getTime() - row.lastCapturedAt.getTime()) / 1000)
				: null
		return { ...row, trackerImage: profileImage(row.trackerImage), lagSeconds, tier }
	})

	withTier.sort(
		(a, b) =>
			TIER_SORT_WEIGHT[a.tier] - TIER_SORT_WEIGHT[b.tier] ||
			(a.lastReceivedAt?.getTime() ?? 0) - (b.lastReceivedAt?.getTime() ?? 0),
	)

	return withTier
}
