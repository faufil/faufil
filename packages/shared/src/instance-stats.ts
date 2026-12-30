// Instance-wide counters, the first tranche of Instance Manager
// read access. Instant-T snapshot only: no time series, no
// per-Organization drill-down (neither was specified when this was written,
// and both stay that way here). Deliberately NOT audited: an aggregate count
// names no one, unlike the audit-logged instance-admin procedures that reach into a
// specific Operation/User/Tracker.
import {
	and,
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
import { isLiveOrganization } from './live-organization'
import { personAccountSql } from './person-accounts'
import { summarizeServerMetricsHour } from './server-metrics'

// The counters of the Vue d'ensemble, and for the first three the number created over the
// last 30 days (« +N sur 30 jours »). No series: the band has no curve.
export const instanceStatsSchema = z.object({
	users: z.object({ total: z.number(), active: z.number(), createdLast30Days: z.number() }),
	organizations: z.object({
		total: z.number(),
		byTier: z.object({ FREE: z.number(), PAID: z.number(), TRIAL: z.number() }),
		createdLast30Days: z.number(),
	}),
	operations: z.object({
		byStatus: z.object({ PREPARING: z.number(), ACTIVE: z.number(), CLOSED: z.number() }),
		createdLast30Days: z.number(),
	}),
	assets: z.object({ total: z.number(), fresh: z.number() }),
	sessions: z.object({ open: z.number() }),
})

export type InstanceStats = z.infer<typeof instanceStatsSchema>

// The flat counters alone — what `captureInstanceStatsSnapshot` persists. Kept as its own
// function so the hourly CronJob never pays for the 30-day counts `getInstanceStats` adds.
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

const CREATED_WINDOW_DAYS = 30

// Flat counters + what was created in the window, one count per table.
export async function getInstanceStats(now: Date = new Date()): Promise<InstanceStats> {
	const since = new Date(now.getTime() - CREATED_WINDOW_DAYS * 24 * 60 * 60 * 1000)
	const [counters, [organizationsCreated], [usersCreated], [operationsCreated]] = await Promise.all(
		[
			getInstanceStatsCounters(now),
			db
				.select({ total: count() })
				.from(organizations)
				.where(and(isLiveOrganization, gte(organizations.createdAt, since))),
			db
				.select({ total: count() })
				.from(users)
				.where(and(personAccountSql(), gte(users.createdAt, since))),
			db.select({ total: count() }).from(operations).where(gte(operations.createdAt, since)),
		],
	)
	return {
		...counters,
		users: { ...counters.users, createdLast30Days: usersCreated?.total ?? 0 },
		organizations: {
			...counters.organizations,
			createdLast30Days: organizationsCreated?.total ?? 0,
		},
		operations: { ...counters.operations, createdLast30Days: operationsCreated?.total ?? 0 },
	}
}

// The hourly snapshot the `capture-instance-stats-snapshot`
// CronJob writes. A plain insert of `getInstanceStatsCounters`'s flat shape; the Santé page
// reads it back for periods over 24 h.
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
