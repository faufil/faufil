// Instance-wide counters, the first tranche of Instance Manager
// read access. Instant-T snapshot only: no time series, no
// per-Organization drill-down (neither was specified when this was written,
// and both stay that way here). Deliberately NOT audited: an aggregate count
// names no one, unlike the audit-logged instance-admin procedures that reach into a
// specific Operation/User/Tracker.
import {
	count,
	db,
	gt,
	gte,
	instanceStatsSnapshots,
	operations,
	organizations,
	sessions,
	sql,
	users,
} from '@faufil/db'
import { STALE_AFTER_MS, generateId } from '@faufil/domain'
import { z } from 'zod'

import { countFreshLiveAssets, countLiveAssets } from './instance-stats-assets'
import { summarizeServerMetricsHour } from './server-metrics'

import {
	STATS_SERIES_WINDOW_DAYS,
	computeCumulativeCreatedSeries,
	computeMaxDailySeries,
	countCreatedSince,
	instanceStatsSeriesPointSchema,
} from './instance-stats-series'
import { isLiveOrganization } from './live-organization'
import { personAccountSql } from './person-accounts'

// Additive over the original flat shape: every field below
// is still here, unchanged, so `instance-stats-page.tsx`-era consumers keep
// compiling. `series`/`createdLast30Days` are new, nested under the counter they
// describe rather than a parallel top-level object, so a tile's number and its own
// mini-courbe can never accidentally read two different counters' data.
export const instanceStatsSchema = z.object({
	users: z.object({
		total: z.number(),
		active: z.number(),
		series: z.array(instanceStatsSeriesPointSchema),
		createdLast30Days: z.number(),
	}),
	organizations: z.object({
		total: z.number(),
		byTier: z.object({ FREE: z.number(), PAID: z.number(), TRIAL: z.number() }),
		series: z.array(instanceStatsSeriesPointSchema),
		createdLast30Days: z.number(),
	}),
	operations: z.object({
		byStatus: z.object({ PREPARING: z.number(), ACTIVE: z.number(), CLOSED: z.number() }),
		// A deliberate decision (docs/design-refs README "écarts voulus"):
		// this series and its variation count Operations *created*, regardless of
		// status — there is no historized status timeline to derive
		// "became active" from.
		series: z.array(instanceStatsSeriesPointSchema),
		createdLast30Days: z.number(),
	}),
	assets: z.object({
		total: z.number(),
		fresh: z.number(),
		// Derived from the hourly `instance_stats_snapshots` table, not from `positions`
		// directly — the tuile shows a trend, and a trend needs the *history* of
		// `fresh`, which only the snapshot table keeps.
		freshSeries: z.array(instanceStatsSeriesPointSchema),
	}),
	sessions: z.object({ open: z.number() }),
})

export type InstanceStats = z.infer<typeof instanceStatsSchema>

// The flat counters alone — what `captureInstanceStatsSnapshot` persists and
// `getInstanceStats` below builds its series on top of. Kept as its own function
// (rather than inlined) so the hourly CronJob pays for exactly one round of these
// queries, never the extra ones `getInstanceStats` issues for the 30-day series.
type InstanceStatsCounters = {
	users: { total: number; active: number }
	organizations: { total: number; byTier: { FREE: number; PAID: number; TRIAL: number } }
	operations: { byStatus: { PREPARING: number; ACTIVE: number; CLOSED: number } }
	assets: { total: number; fresh: number }
	sessions: { open: number }
}

async function getInstanceStatsCounters(now: Date): Promise<InstanceStatsCounters> {
	// "Fraîche" for a Moyen re-uses the exact same 2-minute threshold the map's own
	// "perdu de vue" staleness uses (`STALE_AFTER_MS`) — one
	// definition of "is this position current", not a second one invented here.
	const freshSince = new Date(now.getTime() - STALE_AFTER_MS)

	const [
		// Plain row count on `users` — every account on the instance, regardless of
		// session state.
		[usersRow],
		// "Actif" = holds at least one *not yet expired* session row right now — the
		// fact Better Auth's own `sessions.expiresAt` already carries, not a rolling
		// "seen in the last 30 days" heuristic that would invent its own definition.
		[activeUsersRow],
		// Plain row count on `organizations` — every Organization regardless of Tier.
		[organizationsRow],
		// Split by `tier` (the FREE/PAID gate) — the one Organization axis that
		// actually gates a feature, unlike an Organization's name or member count.
		organizationsByTierRows,
		// Split by the `operations.status` enum verbatim (PREPARING/ACTIVE/CLOSED) —
		// never regrouped into "active/other" (that exact wording is still an open
		// vocabulary question; this counter doesn't add to it).
		operationsByStatusRows,
		// Non-archived Moyens of ACTIVE Operations, all and fresh (instance-stats-assets.ts).
		[assetsRow],
		[freshAssetsRow],
		// "Ouvertes" = every not-yet-expired session row, i.e. a raw COUNT(*) on
		// `sessions` — distinct from `active` above, which counts distinct *users*: one
		// person with two devices logged in holds two open sessions but counts once as
		// an active user.
		[openSessionsRow],
	] = await Promise.all([
		db.select({ total: count() }).from(users).where(personAccountSql()),
		db
			.select({ total: sql<number>`count(distinct ${sessions.userId})` })
			.from(sessions)
			.where(gt(sessions.expiresAt, now)),
		db.select({ total: count() }).from(organizations).where(isLiveOrganization),
		db
			.select({ tier: organizations.tier, total: count() })
			.from(organizations)
			.where(isLiveOrganization)
			.groupBy(organizations.tier),
		db
			.select({ status: operations.status, total: count() })
			.from(operations)
			.groupBy(operations.status),
		countLiveAssets(),
		countFreshLiveAssets(freshSince),
		db.select({ total: count() }).from(sessions).where(gt(sessions.expiresAt, now)),
	])

	return {
		users: {
			total: usersRow?.total ?? 0,
			active: Number(activeUsersRow?.total ?? 0),
		},
		organizations: {
			total: organizationsRow?.total ?? 0,
			byTier: {
				FREE: organizationsByTierRows.find((row) => row.tier === 'FREE')?.total ?? 0,
				PAID: organizationsByTierRows.find((row) => row.tier === 'PAID')?.total ?? 0,
				TRIAL: organizationsByTierRows.find((row) => row.tier === 'TRIAL')?.total ?? 0,
			},
		},
		operations: {
			byStatus: {
				PREPARING: operationsByStatusRows.find((row) => row.status === 'PREPARING')?.total ?? 0,
				ACTIVE: operationsByStatusRows.find((row) => row.status === 'ACTIVE')?.total ?? 0,
				CLOSED: operationsByStatusRows.find((row) => row.status === 'CLOSED')?.total ?? 0,
			},
		},
		assets: {
			total: assetsRow?.total ?? 0,
			fresh: freshAssetsRow?.total ?? 0,
		},
		sessions: {
			open: openSessionsRow?.total ?? 0,
		},
	}
}

// Flat counters + 30-day series. Issues one extra round of
// queries beyond `getInstanceStatsCounters` above: the raw `createdAt` of every
// Organization/User/Operation (the cumulative series is "complete from day one",
// So it can't be limited to the window) and the windowed slice of
// `instance_stats_snapshots` the "Moyens frais" series is built from.
export async function getInstanceStats(now: Date = new Date()): Promise<InstanceStats> {
	const seriesSince = new Date(now.getTime() - STATS_SERIES_WINDOW_DAYS * 24 * 60 * 60 * 1000)

	const [counters, organizationCreations, userCreations, operationCreations, freshSnapshots] =
		await Promise.all([
			getInstanceStatsCounters(now),
			db
				.select({ createdAt: organizations.createdAt })
				.from(organizations)
				.where(isLiveOrganization),
			db.select({ createdAt: users.createdAt }).from(users).where(personAccountSql()),
			db.select({ createdAt: operations.createdAt }).from(operations),
			db
				.select({
					capturedAt: instanceStatsSnapshots.capturedAt,
					value: instanceStatsSnapshots.assetsFresh,
				})
				.from(instanceStatsSnapshots)
				.where(gte(instanceStatsSnapshots.capturedAt, seriesSince)),
		])

	return {
		users: {
			...counters.users,
			series: computeCumulativeCreatedSeries(userCreations, now),
			createdLast30Days: countCreatedSince(userCreations, now),
		},
		organizations: {
			...counters.organizations,
			series: computeCumulativeCreatedSeries(organizationCreations, now),
			createdLast30Days: countCreatedSince(organizationCreations, now),
		},
		operations: {
			...counters.operations,
			series: computeCumulativeCreatedSeries(operationCreations, now),
			createdLast30Days: countCreatedSince(operationCreations, now),
		},
		assets: {
			...counters.assets,
			freshSeries: computeMaxDailySeries(freshSnapshots, now),
		},
		sessions: counters.sessions,
	}
}

// The hourly snapshot the `capture-instance-stats-snapshot`
// CronJob writes. A plain insert of `getInstanceStatsCounters`'s flat shape: no
// series, no derived data — this table IS the raw material the series above read
// back.
export async function captureInstanceStatsSnapshot(now: Date = new Date()): Promise<void> {
	const counters = await getInstanceStatsCounters(now)
	// The elapsed hour of server metrics (all null when none was sampled).
	const server = await summarizeServerMetricsHour(now)
	await db.insert(instanceStatsSnapshots).values({
		...server,
		id: generateId(),
		capturedAt: now,
		usersTotal: counters.users.total,
		usersActive: counters.users.active,
		organizationsTotal: counters.organizations.total,
		organizationsFree: counters.organizations.byTier.FREE,
		organizationsPaid: counters.organizations.byTier.PAID,
		operationsPreparing: counters.operations.byStatus.PREPARING,
		operationsActive: counters.operations.byStatus.ACTIVE,
		operationsClosed: counters.operations.byStatus.CLOSED,
		assetsTotal: counters.assets.total,
		assetsFresh: counters.assets.fresh,
		sessionsOpen: counters.sessions.open,
	})
}
