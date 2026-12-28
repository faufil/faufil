// Instance-administration surface — the
// first consumer of the Instance Manager role. Everything here is a
// platform-level, cross-Operation view reserved to Instance Managers; it is NOT
// scoped to any single Operation's membership the way positionRouter is.
//
// `listTrackerFreshness` is the T1 "Supervision terrain" read model: one row per
// Tracker with an active assignment, across every ACTIVE Operation of the whole
// instance, with a server-computed freshness tier. Deliberately kept out of
// positionRouter (whose every procedure is gated on single-Operation membership)
// so the widened visibility lives behind its own guard and can't be reached via
// an Operation-scoped door.
import {
	and,
	assetPositionHistory,
	assetPositions,
	assets,
	assignments,
	count,
	db,
	desc,
	deviceDebugLogs,
	deviceRegistrations,
	eq,
	findAgent,
	gte,
	instanceAuditLog,
	instanceManagers,
	isNull,
	lt,
	lte,
	operations,
	organizations,
	positions,
	sql,
	users,
} from '@faufil/db'
import {
	INSTANTANEOUS_FRAME_MAX_LAG_SECONDS,
	describeInterval,
	supervisionIntervalSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { isExperimental, isInstanceManager, requireInstanceManager } from '../authorization'
import { buildNextCursor, keysetPage } from '../db-helpers'
import { attentionSignalSchema, listAttentionSignals } from '../instance-attention-signals'
import { logInstanceAuditEvent } from '../instance-audit'
import {
	describeOperationJournalConsultation,
	describeRecentActionsConsultation,
	findOperationJournalContext,
	instanceOperationJournalInputSchema,
	instanceOperationJournalOutputSchema,
	instanceRecentActionsInputSchema,
	instanceRecentActionsOutputSchema,
	listInstanceOperationJournal,
	listInstanceRecentActions,
} from '../instance-journal'
import {
	findInstanceOperationDetail,
	instanceOperationDetailSchema,
	instanceOperationListInputSchema,
	instanceOperationListOutputSchema,
	instanceOperationOrganizationSchema,
	listInstanceOperationOrganizations,
	listInstanceOperations,
} from '../instance-operations'
import {
	instanceOrganizationAdoptionInputSchema,
	instanceOrganizationAdoptionRowSchema,
	listOrganizationAdoption,
} from '../instance-organization-adoption'
import {
	findInstanceOrganizationDetail,
	instanceOrganizationDetailSchema,
} from '../instance-organizations'
import { getInstanceStats, instanceStatsSchema } from '../instance-stats'
import { isAgentSql } from '../instance-user-views'
import {
	findInstanceUserDetail,
	instanceUserDetailSchema,
	instanceUserListInputSchema,
	instanceUserListOutputSchema,
	listInstanceUsers,
} from '../instance-users'
import { profileImage } from '../profile-image'
import { type FreshnessTier, freshnessTier, readTrackerFreshnessConfig } from '../tracker-freshness'
import { protectedProcedure, router } from '../trpc'
import { instanceFieldUsageProcedure } from './instance-field-usage'
import { instanceOrganizationGestures } from './instance-organization-gestures'
import { instanceOrganizationConsumptionProcedure } from './organization-consumption'

// Freshness is measured on `receivedAt` (server ingest), not `capturedAt` (device GPS
// time): "muet" means we've stopped *receiving* frames, however old the GPS fix inside the
// last one was. Thresholds live in the shared `tracker-freshness` module;
// the client only sees the resolved tier, so operators can't disagree on what "muet" means.

// Muets-en-haut: the whole point of the list is to make silent Trackers jump
// out. Within a tier, oldest reception first (nulls — never-received — sort as
// oldest), so the most-stale is always at the very top.
const TIER_SORT_WEIGHT: Record<FreshnessTier, number> = { silent: 0, warning: 1, fresh: 2 }

// Exact row counts across the three position-history tables, shared by
// the pre-purge display (`countPositionHistory`) and the purge mutation itself
// (for its audit trail and report). An exact COUNT(*), not an estimate: on
// `positions` (a multi-million-row hypertable) this can be slow, but the number
// is what the operator decides on, so an estimate would defeat its own purpose.
const positionHistoryCountsSchema = z.object({
	positions: z.number(),
	assetPositionHistory: z.number(),
	assetPositions: z.number(),
})

async function countPositionHistoryTables(): Promise<z.infer<typeof positionHistoryCountsSchema>> {
	const [[positionsRow], [historyRow], [currentRow]] = await Promise.all([
		db.select({ total: count() }).from(positions),
		db.select({ total: count() }).from(assetPositionHistory),
		db.select({ total: count() }).from(assetPositions),
	])
	return {
		positions: positionsRow?.total ?? 0,
		assetPositionHistory: historyRow?.total ?? 0,
		assetPositions: currentRow?.total ?? 0,
	}
}

export const instanceAdminRouter = router({
	// Cheap boolean the App PC uses to gate the "Administration d'instance" route
	// (client-side) and conditionally render its nav entry. The real enforcement
	// is each data procedure's own `requireInstanceManager`; this only decides
	// what UI to show, so it is non-throwing rather than a FORBIDDEN.
	amInstanceManager: protectedProcedure
		.output(z.object({ isInstanceManager: z.boolean() }))
		.query(async ({ ctx }) => ({ isInstanceManager: await isInstanceManager(ctx.session) })),

	// Same non-throwing, UI-gating shape as amInstanceManager.
	amExperimental: protectedProcedure
		.output(z.object({ experimental: z.boolean() }))
		.query(async ({ ctx }) => ({ experimental: await isExperimental(ctx.session) })),

	// Instance Manager management (tracer-bullet A2). Grant is open to any
	// Instance Manager (an IM can designate another); revoke is guarded by a
	// server-side last-manager rail so the instance can never be left with zero
	// managers (and therefore ungovernable — nobody could grant the role back).
	// Every grant/revoke writes a platform audit event.
	listManagers: protectedProcedure
		.output(
			z.array(
				z.object({
					userId: z.string(),
					name: z.string().nullable(),
					email: z.string().nullable(),
					grantedByUserId: z.string().nullable(),
					grantedAt: z.date(),
				}),
			),
		)
		.query(async ({ ctx }) => {
			await requireInstanceManager(ctx.session)
			return (
				db
					.select({
						userId: instanceManagers.userId,
						name: users.name,
						email: users.email,
						grantedByUserId: instanceManagers.grantedByUserId,
						grantedAt: instanceManagers.grantedAt,
					})
					.from(instanceManagers)
					// leftJoin (not inner) so a manager whose user row is somehow gone still
					// lists (nameless) rather than silently vanishing from the roster.
					.leftJoin(users, eq(users.id, instanceManagers.userId))
					.orderBy(instanceManagers.grantedAt)
			)
		}),

	grant: protectedProcedure
		.input(z.object({ userId: z.string() }))
		.output(z.object({ userId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			const [user] = await db
				.select({ id: users.id, email: users.email })
				.from(users)
				.where(eq(users.id, input.userId))
			if (!user) {
				throw new TRPCError({ code: 'NOT_FOUND', message: 'No such user' })
			}

			// Never an Agent: the role reads every Organization.
			if (await findAgent(user.id)) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'An Agent cannot be a manager' })
			}

			const [existing] = await db
				.select()
				.from(instanceManagers)
				.where(eq(instanceManagers.userId, user.id))
			if (existing) {
				throw new TRPCError({ code: 'CONFLICT', message: 'User is already an Instance Manager' })
			}

			await db
				.insert(instanceManagers)
				.values({ userId: user.id, grantedByUserId: ctx.session.user.id })
			await logInstanceAuditEvent({
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				action: 'instanceManager.granted',
				targetType: 'user',
				targetId: user.id,
				description: `Attribution du rôle Instance Manager à ${user.email}`,
			})
			return { userId: user.id }
		}),

	revoke: protectedProcedure
		.input(z.object({ userId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			const [target] = await db
				.select()
				.from(instanceManagers)
				.where(eq(instanceManagers.userId, input.userId))
			if (!target) {
				throw new TRPCError({ code: 'NOT_FOUND', message: 'User is not an Instance Manager' })
			}

			// Last-manager rail — checked server-side (the UI can hide the button, but
			// the guarantee must live here): revoking when only one manager remains is
			// rejected regardless of who asks, including self-removal.
			const [managerCount] = await db.select({ total: count() }).from(instanceManagers)
			if ((managerCount?.total ?? 0) <= 1) {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: 'Cannot remove the last Instance Manager',
				})
			}

			await db.delete(instanceManagers).where(eq(instanceManagers.userId, input.userId))
			await logInstanceAuditEvent({
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				action: 'instanceManager.revoked',
				targetType: 'user',
				targetId: input.userId,
				description: `Retrait du rôle Instance Manager (user ${input.userId})`,
			})
		}),

	// Cross-Operation Tracker freshness list (AC2). One row per Tracker with
	// an active assignment (`assignments.endedAt IS NULL`) in an ACTIVE Operation,
	// across the whole instance, with the freshest frame's timestamps, the
	// receive-vs-capture lag, and the server-computed tier. Optional Organisation
	// / Operation filters narrow it without changing the guard.
	listTrackerFreshness: protectedProcedure
		.input(
			z
				.object({
					organizationId: z.string().uuid().optional(),
					operationId: z.string().uuid().optional(),
				})
				.optional(),
		)
		.output(
			z.array(
				z.object({
					operationId: z.string(),
					operationName: z.string(),
					organizationId: z.string(),
					organizationName: z.string(),
					assetId: z.string(),
					assetName: z.string(),
					// Nullable by design (a user-less Tracker may come later): the read model keys on the
					// Tracker, not the User. Today a Tracker is always a User (positions.userId is NOT
					// NULL), but an Organization Tracker later may carry none: the freshness below
					// depends only on receivedAt/capturedAt, so a null user is a nameless row.
					userId: z.string().nullable(),
					trackerName: z.string().nullable(),
					trackerImage: z.string().nullable(),
					lastReceivedAt: z.date().nullable(),
					lastCapturedAt: z.date().nullable(),
					// Last known position — the freshness map plots each Tracker
					// here, muted ones included (where the device dropped off). Null when
					// the Tracker has an active assignment but never reported a frame.
					lastLat: z.number().nullable(),
					lastLon: z.number().nullable(),
					lagSeconds: z.number().nullable(),
					tier: z.enum(['fresh', 'warning', 'silent']),
				}),
			),
		)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			const { warningSeconds, silentSeconds, lookbackSeconds } = readTrackerFreshnessConfig()
			const nowMs = Date.now()
			const freshnessLookbackSeconds = lookbackSeconds

			// Latest frame per Tracker (operation+user+asset), by *receipt* order. DISTINCT ON keeps
			// the most recently received row per group, with that same frame's capturedAt, so the
			// lag below is that specific frame's, not a mix of two rows.
			//
			// This used to have no WHERE clause at all: a full-history scan on
			// every 15s poll, across every Tracker that has ever reported. Bounded to a
			// lookback window instead — see `positions_received_at_idx` (packages/db) and
			// `NAVIS_TRACKER_FRESHNESS_LOOKBACK_SECONDS` (server-config.ts) for why this
			// specific bound is safe: a Tracker actually gone silent for longer than the
			// window falls out of `latestByTracker` and the left join below correctly
			// resolves it to `lastReceivedAt: null`, which `freshnessTier` already treats
			// identically to "gone silent" (both read as `silent`).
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
				.where(gte(positions.receivedAt, new Date(nowMs - freshnessLookbackSeconds * 1000)))
				.orderBy(
					positions.operationId,
					positions.userId,
					positions.assetId,
					desc(positions.receivedAt),
				)
				.as('latest_by_tracker')

			const rows = await db
				.select({
					operationId: operations.id,
					operationName: operations.name,
					organizationId: organizations.id,
					organizationName: organizations.name,
					assetId: assets.id,
					assetName: assets.name,
					userId: assignments.userId,
					trackerName: users.name,
					trackerImage: users.image,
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
				// leftJoin (not inner) on users so a future user-less Tracker
				// still appears — a nameless row, not a dropped one.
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
		}),

	// Drill-down onto a single Tracker's raw `positions` frames.
	// Same cursor/cap shape as positionRouter.listRaw — but that one is
	// single-Operation and gated on membership; this reads cross-Operation behind
	// `requireInstanceManager`, over a bounded past window, so an Instance Manager can
	// inspect *why* a Tracker went silent (the per-frame receivedAt/capturedAt gap and
	// lag) rather than only *that* it did. Reads the raw table, never the smoothed
	// assetPositionHistory trail — the gaps and lag are exactly what smoothing erases.
	//
	// Reaches any Operation within the nominative retention window, closed
	// ones included (post-hoc investigation) — no `operations.status` filter, unlike the
	// freshness list above. Anonymized history rows (identifiers stripped) never match a
	// concrete `userId`, so they fall out naturally; the 1/6/24h window sits far inside
	// the months-long retention boundary regardless.
	listTrackerFrames: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				assetId: z.string().uuid(),
				// The Tracker's User. Nullable for forward-compat: a future
				// Organization Tracker carries no user — `null` then means "the user-less
				// Tracker on this Asset", matched with IS NULL rather than an equality.
				userId: z.string().nullable(),
				// An explicit interval, replacing the 1/6/24h window that always ended at
				// *now*, so a past slot, the one gesture supervision is for, was out of reach.
				// `z.coerce.date()`, not `z.date()`: this inline input is the *first*
				// gate the wire hits (before the `supervisionIntervalSchema.parse` below), so
				// it must accept the client's ISO string too, or the request 400s here. No
				// data transformer on tRPC in this repo.
				from: z.coerce.date(),
				to: z.coerce.date(),
				// Hide frames that were replayed from the device's offline queue.
				// Independent axis from the interval above: that one says *when the position
				// was taken*, this one says *how late it arrived*.
				instantaneousOnly: z.boolean().default(false),
				limit: z.number().int().min(1).max(100).default(50),
				cursor: z.object({ capturedAt: z.string(), id: z.string() }).nullish(),
			}),
		)
		.output(
			z.object({
				rows: z.array(
					z.object({
						id: z.string(),
						lat: z.number(),
						lon: z.number(),
						accuracy: z.number(),
						heading: z.number().nullable(),
						speed: z.number().nullable(),
						batteryLevel: z.number().nullable(),
						capturedAt: z.date(),
						receivedAt: z.date(),
						lagSeconds: z.number(),
					}),
				),
				nextCursor: z.object({ capturedAt: z.string(), id: z.string() }).nullable(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			// Validated through the shared schema rather than a local `.refine`, so this and
			// the diagnostic-log read cannot drift apart on what a valid interval is — they
			// are driven by one control on screen.
			const interval = supervisionIntervalSchema.parse({ from: input.from, to: input.to })
			const cursor = input.cursor
				? { capturedAt: new Date(input.cursor.capturedAt), id: input.cursor.id }
				: null

			// Audit the consultation ONCE per drill-down open (the first, cursor-less page): the
			// sensitive act is opening a named person's location history, not each page; the
			// freshness list itself is not audited. Fail-closed: the sink throws on write
			// failure, so a consultation that can't be recorded serves no frame.
			if (!cursor) {
				const [tracker] = input.userId
					? await db.select({ name: users.name }).from(users).where(eq(users.id, input.userId))
					: []
				await logInstanceAuditEvent({
					actorUserId: ctx.session.user.id,
					origin: ctx.origin,
					action: 'tracker.rawFrames.viewed',
					targetType: 'tracker',
					targetId: input.userId ?? input.assetId,
					// The interval consulted, not a duration. The registry is the trace
					// of "who consulted whose precise position, and over what period"; a
					// description that loses the period degrades it.
					description: `Consultation des trames brutes de ${
						tracker?.name ?? 'Tracker sans utilisateur'
					} (${describeInterval(interval)})`,
					metadata: {
						operationId: input.operationId,
						assetId: input.assetId,
						userId: input.userId,
						from: interval.from.toISOString(),
						to: interval.to.toISOString(),
						// Two consultations of the same Tracker over the same interval
						// do not show the same thing depending on this flag, so the registry
						// must be able to reflect it. Not a new action: it is the same
						// consultation, filtered.
						instantaneousOnly: input.instantaneousOnly,
					},
				})
			}

			const rows = await db
				.select({
					id: positions.id,
					lat: positions.lat,
					lon: positions.lon,
					accuracy: positions.accuracy,
					heading: positions.heading,
					speed: positions.speed,
					batteryLevel: positions.batteryLevel,
					capturedAt: positions.capturedAt,
					receivedAt: positions.receivedAt,
				})
				.from(positions)
				.where(
					and(
						eq(positions.operationId, input.operationId),
						eq(positions.assetId, input.assetId),
						input.userId ? eq(positions.userId, input.userId) : isNull(positions.userId),
						gte(positions.capturedAt, interval.from),
						// The upper bound also makes the keyset pagination *more* stable than
						// before: new frames can no longer insert themselves at the head while
						// an operator is paging through.
						lte(positions.capturedAt, interval.to),
						// In SQL, deliberately: the list is keyset-paginated 50 at a
						// time, and filtering afterwards in JS would give pages of
						// unpredictable size — "Charger plus" fetching 50 rows to show 3, and
						// "empty list" becoming indistinguishable from "end of pagination".
						// It also must not be built on the `lagSeconds` computed below, which
						// only exists after the query, and therefore after the LIMIT.
						input.instantaneousOnly
							? sql`${positions.receivedAt} - ${positions.capturedAt} <= make_interval(secs => ${INSTANTANEOUS_FRAME_MAX_LAG_SECONDS})`
							: undefined,
						cursor
							? keysetPage(
									lt(positions.capturedAt, cursor.capturedAt),
									eq(positions.capturedAt, cursor.capturedAt),
									lt(positions.id, cursor.id),
								)
							: undefined,
					),
				)
				.orderBy(desc(positions.capturedAt), desc(positions.id))
				.limit(input.limit)

			const withLag = rows.map((row) => ({
				...row,
				lagSeconds: Math.max(0, (row.receivedAt.getTime() - row.capturedAt.getTime()) / 1000),
			}))

			return {
				rows: withLag,
				nextCursor: buildNextCursor(rows, input.limit, (last) => ({
					capturedAt: last.capturedAt.toISOString(),
					id: last.id,
				})),
			}
		}),

	// Platform audit-log read path. Paginated,
	// reverse-chronological read of `instance_audit_log` — the register the write
	// path fills — optionally narrowed to one actor and/or a recent time
	// window. Keyset pagination on (createdAt, id) like listTrackerFrames.
	// Consultation of the audit log itself is deliberately NOT audited (that would
	// recurse); it is already gated to Instance Managers.
	listAuditLog: protectedProcedure
		.input(
			z.object({
				actorUserId: z.string().optional(),
				// undefined = all time (the register has indefinite retention); a value
				// narrows to events at most that many hours old.
				windowHours: z.number().int().positive().optional(),
				limit: z.number().int().min(1).max(100).default(50),
				cursor: z.object({ createdAt: z.string(), id: z.string() }).nullish(),
			}),
		)
		.output(
			z.object({
				rows: z.array(
					z.object({
						id: z.string(),
						actorUserId: z.string(),
						actorName: z.string().nullable(),
						actorImage: z.string().nullable(),
						actorIsAgent: z.boolean(), // The robot in place of a photo
						action: z.string(),
						targetType: z.string().nullable(),
						targetId: z.string().nullable(),
						description: z.string(),
						metadata: z.unknown().nullable(),
						createdAt: z.date(),
					}),
				),
				nextCursor: z.object({ createdAt: z.string(), id: z.string() }).nullable(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			// The cursor's createdAt is compared and re-emitted at full timestamptz (microsecond)
			// precision, NOT via a JS Date. Two rows can share a millisecond but differ in
			// microseconds; a Date round-trip floors both sides to milliseconds, and the truncated
			// cursor then sorts *below* a same-ms row it should sit above: that row passes neither
			// keyset branch and is silently dropped. So the cursor stays the raw `::text` string,
			// compared with `::timestamptz`, exactly consistent with the ORDER BY. `since` stays a
			// Date: a window boundary needs no sub-millisecond precision.
			const cursor = input.cursor
			const since = input.windowHours ? new Date(Date.now() - input.windowHours * 3_600_000) : null

			const rows = await db
				.select({
					id: instanceAuditLog.id,
					actorUserId: instanceAuditLog.actorUserId,
					// leftJoin (no FK on actorUserId — the register survives account
					// deletion) so a deleted actor still lists, just nameless.
					actorName: users.name,
					actorImage: users.image,
					actorIsAgent: isAgentSql(),
					action: instanceAuditLog.action,
					targetType: instanceAuditLog.targetType,
					targetId: instanceAuditLog.targetId,
					description: instanceAuditLog.description,
					metadata: instanceAuditLog.metadata,
					createdAt: instanceAuditLog.createdAt,
					// Full-precision timestamptz string, used only to build nextCursor.
					createdAtCursor: sql<string>`${instanceAuditLog.createdAt}::text`,
				})
				.from(instanceAuditLog)
				.leftJoin(users, eq(users.id, instanceAuditLog.actorUserId))
				.where(
					and(
						input.actorUserId ? eq(instanceAuditLog.actorUserId, input.actorUserId) : undefined,
						since ? gte(instanceAuditLog.createdAt, since) : undefined,
						cursor
							? keysetPage(
									sql`${instanceAuditLog.createdAt} < ${cursor.createdAt}::timestamptz`,
									sql`${instanceAuditLog.createdAt} = ${cursor.createdAt}::timestamptz`,
									lt(instanceAuditLog.id, cursor.id),
								)
							: undefined,
					),
				)
				.orderBy(desc(instanceAuditLog.createdAt), desc(instanceAuditLog.id))
				.limit(input.limit)

			return {
				rows: rows.map(({ createdAtCursor: _drop, ...row }) => ({
					...row,
					actorImage: profileImage(row.actorImage),
				})),
				nextCursor: buildNextCursor(rows, input.limit, (last) => ({
					createdAt: last.createdAtCursor,
					id: last.id,
				})),
			}
		}),

	// What the Tracker's device *is*: platform, OS version, app version, model. Its own
	// procedure, not more columns on `listTrackerFreshness` (polled every 15s for every Tracker):
	// detail-panel data, only wanted while a panel is open.
	//
	// One device per call — the most recently seen. A User may register several (phone
	// replaced, dual boot, a tablet); `lastSeenAt` desc answers "what are they on now"
	// rather than picking arbitrarily.
	//
	// Not separately audited: it fires alongside listTrackerFrames' first page (the same
	// panel opening), which already records the consultation — auditing again
	// would double-log one act, the same reasoning the drill-down's other reads use.
	getTrackerDevice: protectedProcedure
		.input(z.object({ userId: z.string().nullable() }))
		.output(
			z
				.object({
					platform: z.string(),
					osVersion: z.string().nullable(),
					appVersion: z.string().nullable(),
					deviceModel: z.string().nullable(),
					lastSeenAt: z.date(),
					// Where these values came from. A diagnostic-log upload and a push
					// registration answer subtly different questions ("what did the app last
					// say it is running" versus "what device is currently registered for
					// push"), so the screen must be able to tell them apart rather than
					// present the weaker source as if it were the stronger one.
					source: z.enum(['device-registration', 'diagnostic-log']),
				})
				.nullable(),
		)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			// A user-less Tracker (a later possibility) has no device registry entry at
			// all — there is no user to have registered one. Null, not an empty query.
			if (input.userId === null) return null

			const [registered] = await db
				.select({
					platform: deviceRegistrations.platform,
					osVersion: deviceRegistrations.osVersion,
					appVersion: deviceRegistrations.appVersion,
					deviceModel: deviceRegistrations.deviceModel,
					lastSeenAt: deviceRegistrations.lastSeenAt,
				})
				.from(deviceRegistrations)
				.where(eq(deviceRegistrations.userId, input.userId))
				.orderBy(desc(deviceRegistrations.lastSeenAt))
				.limit(1)

			if (registered) return { ...registered, source: 'device-registration' as const }

			// No push registration. Today that is *unconditionally* the case on
			// Android: the native UnifiedPush distributor is not wired yet, so
			// `device.register` is never called and the strip read "Appareil inconnu" for
			// every Android tester — while the panel one section below was already showing
			// that same person's uploaded diagnostic log, which carries its own
			// platform/OS/app context and is populated on every foreground regardless of
			// push. The data was there; the strip simply was not looking at it.
			const [uploaded] = await db
				.select({
					platform: deviceDebugLogs.platform,
					osVersion: deviceDebugLogs.osVersion,
					appVersion: deviceDebugLogs.appVersion,
					lastSeenAt: deviceDebugLogs.createdAt,
				})
				.from(deviceDebugLogs)
				.where(eq(deviceDebugLogs.userId, input.userId))
				.orderBy(desc(deviceDebugLogs.createdAt))
				.limit(1)

			if (!uploaded) return null

			return {
				...uploaded,
				// The upload does not capture the hardware model. It stays unknown rather
				// than being guessed from the platform — a fabricated model would be worse
				// than an absent one on a screen whose whole job is to say what is actually known.
				deviceModel: null,
				source: 'diagnostic-log' as const,
			}
		}),

	// Pre-purge row counts — the read-only companion to the mutation
	// below, so the "Données" tab can show the operator the current scale
	// before they click, ahead of the after-the-fact report.
	countPositionHistory: protectedProcedure
		.output(positionHistoryCountsSchema)
		.query(async ({ ctx }) => {
			await requireInstanceManager(ctx.session)
			return countPositionHistoryTables()
		}),

	// Manual, instance-wide purge of position history — a blunt operator
	// reset, not the retention pipeline (anonymization, then
	// purge policy): "all or nothing, whole instance", for resetting a demo/beta
	// instance between trials or shedding test-run noise before that pipeline
	// exists. `points_of_interest` is a business entity, not position history,
	// and stays untouched — along with the Journal (exempt from purges),
	// `instance_audit_log`, `assignments`, `assets`, `trackers`.
	//
	// TRUNCATE, not DELETE: none of the three tables has an incoming foreign key
	// (verified against the schema), so no CASCADE is needed, and a DELETE on
	// `positions` — a multi-million-row TimescaleDB hypertable — is
	// exactly what this avoids.
	//
	// Row counts are read before the TRUNCATE, for the audit trail and the
	// caller's report. TRUNCATE and the audit write share one transaction
	// (TRUNCATE is transactional in Postgres, and `instance_audit_log` is never
	// purged) so either both survive or neither does: no window where the
	// instance is emptied without a trace.
	purgeAllPositionHistory: protectedProcedure
		.output(positionHistoryCountsSchema)
		.mutation(async ({ ctx }) => {
			await requireInstanceManager(ctx.session)

			const {
				positions: positionsCount,
				assetPositionHistory: historyCount,
				assetPositions: currentCount,
			} = await countPositionHistoryTables()

			await db.transaction(async (tx) => {
				await tx.execute(
					sql`TRUNCATE TABLE "positions", "asset_position_history", "asset_positions", "tour_routes"`,
				)
				await logInstanceAuditEvent(
					{
						actorUserId: ctx.session.user.id,
						origin: ctx.origin,
						action: 'positionHistory.purged',
						targetType: 'instance',
						targetId: null,
						description: `Purge de tout l'historique de position de l'instance (${positionsCount} positions, ${historyCount} traces, ${currentCount} projections)`,
						metadata: {
							positionsCount,
							assetPositionHistoryCount: historyCount,
							assetPositionsCount: currentCount,
						},
					},
					tx,
				)
			})

			return {
				positions: positionsCount,
				assetPositionHistory: historyCount,
				assetPositions: currentCount,
			}
		}),

	// instance-wide counters, the first tranche of Instance Manager
	// read access. Query logic lives in `../instance-stats`
	// (house pattern: this router stays a thin gate + wiring layer, see
	// `instance-audit.ts`/`tracker-freshness.ts` for the same split). Deliberately NOT
	// audited: an aggregate count names no one, unlike every procedure
	// above that reaches into a specific Operation/User/Tracker.
	getStats: protectedProcedure.output(instanceStatsSchema).query(async ({ ctx }) => {
		await requireInstanceManager(ctx.session)
		return getInstanceStats()
	}),
	// App Terrain usage over 30 days; queries in `../instance-field-usage`.
	getFieldUsage: instanceFieldUsageProcedure,

	// The "À traiter" encart's closed list of signals. Query
	// logic lives in `../instance-attention-signals` (same thin-router split as
	// getStats above). Deliberately NOT audited: every signal
	// names an Operation or an Organization, never a person — `inactiveUsers`
	// itself renders only a count, no user identifier at all.
	listAttentionSignals: protectedProcedure
		.output(z.array(attentionSignalSchema))
		.query(async ({ ctx }) => {
			await requireInstanceManager(ctx.session)
			return listAttentionSignals()
		}),

	// The "Adoption par Organisation" encart and "Annuaire
	// des Organisations" full list. Query logic lives in
	// `../instance-organization-adoption` (same thin-router split as getStats
	// above). Deliberately NOT audited: names, tiers and aggregate counts stay
	// structural, same carve-out as listOperations/listUsers.
	listOrganizationAdoption: protectedProcedure
		.input(instanceOrganizationAdoptionInputSchema)
		.output(z.array(instanceOrganizationAdoptionRowSchema))
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			return listOrganizationAdoption(input)
		}),

	// instance-wide User directory. Query logic lives in
	// `../instance-users` (same thin-router split as getStats above). Deliberately
	// NOT audited (same reasoning as getStats and the freshness list at
	// the top of this file): a list of names is a directory, not a consultation of
	// any one person's record — the detail record below is where that line is
	// crossed.
	listUsers: protectedProcedure
		.input(instanceUserListInputSchema)
		.output(instanceUserListOutputSchema)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			return listInstanceUsers(input)
		}),

	// A single User's detail record (query logic in
	// `../instance-users`, same split). Audited once per opening (same
	// drill-down precedent as listTrackerFrames above): fail-closed, the sink throws
	// on write failure, and the record found by `findInstanceUserDetail` is
	// only returned once that write has succeeded — a consultation that can't be
	// recorded never serves a record. No record found ⇒ nothing to audit either
	// (opening a record audits, a miss does not open one).
	getUser: protectedProcedure
		.input(z.object({ userId: z.string() }))
		.output(instanceUserDetailSchema.nullable())
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			const record = await findInstanceUserDetail(input.userId)
			if (!record) return null

			await logInstanceAuditEvent({
				actorUserId: ctx.session.user.id,
				origin: ctx.origin,
				action: 'instanceUser.viewed',
				targetType: 'user',
				targetId: record.id,
				description: `Consultation de la fiche de ${record.name} (${record.email})`,
			})

			return record
		}),

	// instance-wide Operation list. Query logic lives in
	// `../instance-operations` (same thin-router split as getStats/listUsers
	// above). Deliberately NOT audited (same reasoning as
	// listUsers): counters and a status are structural metadata, not the
	// nominative content the cross-Operation Journal read crosses into.
	listOperations: protectedProcedure
		.input(instanceOperationListInputSchema)
		.output(instanceOperationListOutputSchema)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			return listInstanceOperations(input)
		}),

	// Organization filter options for listOperations above. Query logic lives in
	// `../instance-operations`, same thin-router split as listOperations/getOperation.
	listOrganizations: protectedProcedure
		.output(z.array(instanceOperationOrganizationSchema))
		.query(async ({ ctx }) => {
			await requireInstanceManager(ctx.session)
			return listInstanceOperationOrganizations()
		}),

	// A single Operation's detail record (query logic in
	// `../instance-operations`, same split). Deliberately NOT audited, same
	// reasoning as listOperations: participating Organizations, members with
	// their role, and Assets stay structural (a list of
	// members is not nominative content) — the Journal is where that line moves.
	getOperation: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(instanceOperationDetailSchema.nullable())
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			return findInstanceOperationDetail(input.operationId)
		}),

	// A single Organization's detail record (query logic in
	// `../instance-organizations`, same split as getOperation/getUser above).
	// Deliberately NOT audited: members with their Organization Role, owned
	// Operations and provisioning-invite metadata stay structural
	// (same carve-out as getOperation) — the line only moves once
	// the fiche shows something nominative beyond names and roles.
	getOrganization: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(instanceOrganizationDetailSchema.nullable())
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			return findInstanceOrganizationDetail(input.organizationId)
		}),

	getOrganizationConsumption: instanceOrganizationConsumptionProcedure,

	...instanceOrganizationGestures, // Palier, block/unblock: audited in the Registre.

	// The complete cross-Operation Journal read: any Instance
	// Manager reads any Operation's full Journal, `log_entries.content` (a
	// Message's full text included) and all, by deliberate decision
	// — no masking. Two deliberate departures from `logEntry.list`: the author
	// join is LEFT (an anonymized `system` entry must reach the reader, not
	// disappear — same precedent as `logEntry.exportEntries`), and the
	// `visibility` filter does not apply at all (this is the full register, not
	// an audience reconstruction). Audited once per opening (the first,
	// cursor-less page), fail-closed and before the query runs — same
	// drill-down discipline as `listTrackerFrames`/`getUser` above.
	getOperationJournal: protectedProcedure
		.input(instanceOperationJournalInputSchema)
		.output(instanceOperationJournalOutputSchema)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			if (!input.cursor) {
				const context = await findOperationJournalContext(input.operationId)
				await logInstanceAuditEvent({
					actorUserId: ctx.session.user.id,
					origin: ctx.origin,
					action: 'operationJournal.viewed',
					targetType: 'operation',
					targetId: input.operationId,
					description: describeOperationJournalConsultation(
						context.operationName,
						context.organizationName,
						input.filter,
					),
					metadata: {
						operationId: input.operationId,
						organizationId: context.organizationId,
						organizationName: context.organizationName,
						filter: input.filter ?? null,
					},
				})
			}

			return listInstanceOperationJournal(input)
		}),

	// The "qu'est-ce qui bouge en ce moment" flow: the
	// instance's most recent Journal entries across every Operation, each
	// carrying its own Operation and owning Organization. Same audit discipline
	// as getOperationJournal above; its description names the window consulted
	// rather than a single Operation, since there isn't one.
	listRecentActions: protectedProcedure
		.input(instanceRecentActionsInputSchema)
		.output(instanceRecentActionsOutputSchema)
		.query(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)

			if (!input.cursor) {
				await logInstanceAuditEvent({
					actorUserId: ctx.session.user.id,
					origin: ctx.origin,
					action: 'instanceJournal.recentActionsViewed',
					targetType: null,
					targetId: null,
					description: describeRecentActionsConsultation(input.filter, input.limit),
					metadata: { limit: input.limit, filter: input.filter ?? null },
				})
			}

			return listInstanceRecentActions(input)
		}),
})
