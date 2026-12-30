import {
	and,
	assetPositionHistory,
	assetPositions,
	assets,
	assignments,
	count,
	db,
	deviceDebugLogs,
	deviceRegistrations,
	eq,
	instanceAuditLog,
	instanceManagers,
	operationMembers,
	pointsOfInterest,
	pool,
	positions,
	trackers,
	users,
} from '@faufil/db'
import { INSTANTANEOUS_FRAME_MAX_LAG_SECONDS } from '@faufil/domain'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { openedOperationWithAssetAs } from '../testing/opened-operation'
import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	lastHours,
	signUpAndAuthenticate,
} from '../testing/router-harness'

import { requireInstanceManager } from '../authorization'
import { logInstanceAuditEvent } from '../instance-audit'
import { insertAndPublishPosition } from '../position-ingest'
import { recomputeAssetPosition } from '../realtime'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

describe('requireInstanceManager (Instance Manager role primitive)', () => {
	// signUpAndAuthenticate's ctx.session is typed `... | null` (it's what a real
	// request context carries) but is always populated here — narrow it for the
	// guard rather than reaching for a non-null assertion the codebase avoids.
	function authedSession(ctx: Context): NonNullable<Context['session']> {
		if (!ctx.session) throw new Error('expected an authenticated context')
		return ctx.session
	}

	// The guard reads presence of an `instance_managers` row for the caller and
	// nothing else — orthogonal to Organization/Operation Role (these users hold
	// neither and the seeded one still passes). The row is inserted directly, not
	// via a grant procedure: those don't exist yet (out of scope, → A2), so the
	// table + guard are the whole surface to exercise at this tracer-bullet stage.
	it('passes a user seeded into instance_managers and FORBIDs one who is not', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const { userId: granterId } = await signUpAndAuthenticate()
		const { ctx: strangerCtx } = await signUpAndAuthenticate()

		// Before any grant, an authenticated user is treated exactly like a stranger.
		await expect(requireInstanceManager(authedSession(ctx))).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		await db.insert(instanceManagers).values({ userId, grantedByUserId: granterId })

		// Presence of the row is the grant — the guard now resolves (no throw).
		await expect(requireInstanceManager(authedSession(ctx))).resolves.toBeUndefined()

		// Presence is per-user: another authenticated user with no row is still
		// FORBIDDEN, confirming the guard isn't a global on/off switch.
		await expect(requireInstanceManager(authedSession(strangerCtx))).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})
})

describe('logInstanceAuditEvent (platform audit sink)', () => {
	it('writes an immutable audit entry, readable as-is, with no operationId needed', async () => {
		const { userId } = await signUpAndAuthenticate()
		// A structured metadata payload to prove the jsonb round-trips verbatim.
		const metadata = {
			window: { from: '2026-08-01T00:00:00Z', to: '2026-08-02T00:00:00Z' },
			frameCount: 3,
		}

		// No operationId anywhere in the call — the sink is platform-level, not
		// Operation-scoped (AC: "l'écriture ne dépend d'aucun operationId").
		await logInstanceAuditEvent({
			actorUserId: userId,
			action: 'tracker.rawFrames.viewed',
			targetType: 'operation',
			targetId: crypto.randomUUID(),
			description: 'Consultation des trames brutes',
			metadata,
		})

		const rows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, userId))
		expect(rows).toHaveLength(1)
		const [entry] = rows
		expect(entry).toMatchObject({
			actorUserId: userId,
			action: 'tracker.rawFrames.viewed',
			targetType: 'operation',
			description: 'Consultation des trames brutes',
			metadata,
		})
		expect(entry?.id).toBeTruthy()
		expect(entry?.createdAt).toBeInstanceOf(Date)
	})

	it('stores nullable target fields as null when omitted, metadata carrying just the origin', async () => {
		const { userId } = await signUpAndAuthenticate()
		await logInstanceAuditEvent({
			actorUserId: userId,
			action: 'instanceManager.granted',
			description: 'Attribution du rôle Instance Manager',
		})
		const [entry] = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, userId))
		expect(entry?.targetType).toBeNull()
		expect(entry?.targetId).toBeNull()
		// Metadata is no longer null-when-omitted: the sink now always stamps
		// the call origin (safe non-`mcp` default here, as no origin was supplied).
		expect(entry?.metadata).toEqual({ origin: 'web' })
	})
})

describe('instanceAdmin.listTrackerFreshness (cross-Operation Tracker freshness)', () => {
	// Seeds one Operation owned by `orgId` (created by `ctx`'s user, who is thus its
	// Operation ADMIN and can self-assign) with a self-assignment and, optionally, a
	// single latest position at a chosen age. `receivedOffsetSeconds: null` → active
	// assignment but no frame ever (must read as 'silent'). `activate: false` leaves
	// it PREPARING; `endAssignment` ends the assignment — both must be excluded from
	// the cross-Operation ACTIVE/active-assignment view.
	async function seedTracker(
		ctx: Context,
		userId: string,
		orgId: string,
		opts: { activate?: boolean; receivedOffsetSeconds?: number | null; endAssignment?: boolean },
	) {
		const create = opts.activate === false ? createOperationWithAssetAs : openedOperationWithAssetAs
		const { operation, asset } = await create(ctx, orgId)
		const assignment = await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId,
			assetId: asset.id,
		})
		if (opts.endAssignment) {
			await db
				.update(assignments)
				.set({ endedAt: new Date() })
				.where(eq(assignments.id, assignment.id))
		}
		if (opts.receivedOffsetSeconds != null) {
			const receivedAt = new Date(Date.now() - opts.receivedOffsetSeconds * 1000)
			const capturedAt = new Date(receivedAt.getTime() - 2000) // a 2s receive lag
			await db.insert(positions).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId,
				assetId: asset.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 5,
				capturedAt,
				receivedAt,
			})
		}
		return { operationId: operation.id, assetId: asset.id }
	}

	it('lists active-assignment Trackers across ACTIVE Operations with server tiers, muets-en-haut', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		// Default thresholds (60 / 300 s): 10s→fresh, 120s→warning, 600s→silent.
		const fresh = await seedTracker(ctx, userId, org.id, { receivedOffsetSeconds: 10 })
		const warning = await seedTracker(ctx, userId, org.id, { receivedOffsetSeconds: 120 })
		const silent = await seedTracker(ctx, userId, org.id, { receivedOffsetSeconds: 600 })
		const noFrame = await seedTracker(ctx, userId, org.id, { receivedOffsetSeconds: null })
		// Excluded cases: a PREPARING (non-ACTIVE) Operation, and an ended assignment.
		const prepared = await seedTracker(ctx, userId, org.id, {
			activate: false,
			receivedOffsetSeconds: 5,
		})
		const ended = await seedTracker(ctx, userId, org.id, {
			receivedOffsetSeconds: 5,
			endAssignment: true,
		})

		// Before any grant: FORBIDDEN (AC5), and the client boolean is false.
		await expect(createCaller(ctx).instanceAdmin.listTrackerFreshness()).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
		expect(await createCaller(ctx).instanceAdmin.amInstanceManager()).toEqual({
			isInstanceManager: false,
		})

		await db.insert(instanceManagers).values({ userId })
		expect(await createCaller(ctx).instanceAdmin.amInstanceManager()).toEqual({
			isInstanceManager: true,
		})

		// The view is instance-wide (other tests seed their own trackers), so scope
		// assertions to this test's own Operations.
		const all = await createCaller(ctx).instanceAdmin.listTrackerFreshness()
		const active = [fresh, warning, silent, noFrame]
		const mine = all.filter((r) => active.some((s) => s.operationId === r.operationId))

		expect(mine.map((r) => r.operationId).sort()).toEqual(active.map((s) => s.operationId).sort())
		expect(all.some((r) => r.operationId === prepared.operationId)).toBe(false)
		expect(all.some((r) => r.operationId === ended.operationId)).toBe(false)

		const tierByOp = new Map(mine.map((r) => [r.operationId, r.tier]))
		expect(tierByOp.get(fresh.operationId)).toBe('fresh')
		expect(tierByOp.get(warning.operationId)).toBe('warning')
		expect(tierByOp.get(silent.operationId)).toBe('silent')
		expect(tierByOp.get(noFrame.operationId)).toBe('silent')

		const freshRow = mine.find((r) => r.operationId === fresh.operationId)
		expect(freshRow?.userId).toBe(userId)
		expect(freshRow?.organizationName).toBe(org.name)
		expect(freshRow?.lagSeconds).toBeCloseTo(2, 0)
		// Last known position carried through for the map.
		expect(freshRow?.lastLat).toBeCloseTo(48.85, 5)
		expect(freshRow?.lastLon).toBeCloseTo(2.35, 5)
		const noFrameRow = mine.find((r) => r.operationId === noFrame.operationId)
		expect(noFrameRow?.lastReceivedAt).toBeNull()
		expect(noFrameRow?.lagSeconds).toBeNull()
		// No frame ever → no position to plot.
		expect(noFrameRow?.lastLat).toBeNull()
		expect(noFrameRow?.lastLon).toBeNull()

		// Muets-en-haut: within this subset the silent rows precede the warning,
		// which precedes the fresh (relative order preserved from the global sort).
		const tierOrder = mine.map((r) => r.tier)
		expect(tierOrder.lastIndexOf('silent')).toBeLessThan(tierOrder.indexOf('warning'))
		expect(tierOrder.indexOf('warning')).toBeLessThan(tierOrder.indexOf('fresh'))
	})

	it('narrows to a single Operation when filtered, and FORBIDs non-managers', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const a = await seedTracker(ctx, userId, org.id, { receivedOffsetSeconds: 5 })
		await seedTracker(ctx, userId, org.id, { receivedOffsetSeconds: 5 })
		await db.insert(instanceManagers).values({ userId })

		const filtered = await createCaller(ctx).instanceAdmin.listTrackerFreshness({
			operationId: a.operationId,
		})
		expect(filtered.map((r) => r.operationId)).toEqual([a.operationId])

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).instanceAdmin.listTrackerFreshness({ operationId: a.operationId }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	// The underlying `positions` scan used to have no WHERE clause at all,
	// scanning full history on every 15s poll. It's now bounded to a lookback window;
	// this pins down that a frame older than that window reads exactly like "never
	// reported" (both are `silent`), rather than silently reappearing once bounded.
	it('a frame older than the freshness lookback window reads as silent, same as never having reported', async () => {
		vi.stubEnv('FAUFIL_TRACKER_FRESHNESS_LOOKBACK_SECONDS', '5')
		try {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			await db.insert(instanceManagers).values({ userId })

			// 10s old — inside the default silent threshold (300s) but outside this
			// test's 5s lookback window.
			const beyondLookback = await seedTracker(ctx, userId, org.id, { receivedOffsetSeconds: 10 })

			const all = await createCaller(ctx).instanceAdmin.listTrackerFreshness()
			const row = all.find((r) => r.operationId === beyondLookback.operationId)

			expect(row?.lastReceivedAt).toBeNull()
			expect(row?.tier).toBe('silent')
		} finally {
			vi.unstubAllEnvs()
		}
	})
})

describe('instanceAdmin Instance Manager management', () => {
	it('grants/lists/revokes with the last-manager rail; non-managers are FORBIDDEN', async () => {
		// listManagers and the last-manager rail are instance-wide; the shared test
		// DB accumulates managers from other tests, so start from a known-empty
		// roster to make the count deterministic. Safe within this sequential file —
		// every manager-using test inserts its own row.
		await db.delete(instanceManagers)
		const { userId: managerId, ctx } = await signUpAndAuthenticate()
		const { userId: targetId } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)

		// Not a manager yet → every management procedure is FORBIDDEN (AC5).
		await expect(caller.instanceAdmin.listManagers()).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(caller.instanceAdmin.grant({ userId: targetId })).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		// Bootstrap the caller as an Instance Manager, then it can manage others.
		await db.insert(instanceManagers).values({ userId: managerId })

		// Grant by id → target becomes a manager; a grant audit event is written.
		expect(await caller.instanceAdmin.grant({ userId: targetId })).toEqual({ userId: targetId })
		expect((await caller.instanceAdmin.listManagers()).map((m) => m.userId).sort()).toEqual(
			[managerId, targetId].sort(),
		)
		const grantAudit = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.action, 'instanceManager.granted'),
					eq(instanceAuditLog.targetId, targetId),
				),
			)
		expect(grantAudit).toHaveLength(1)
		expect(grantAudit[0]?.actorUserId).toBe(managerId)

		// Already a manager → CONFLICT; unknown id → NOT_FOUND.
		await expect(caller.instanceAdmin.grant({ userId: targetId })).rejects.toMatchObject({
			code: 'CONFLICT',
		})
		await expect(
			caller.instanceAdmin.grant({ userId: `missing-${crypto.randomUUID()}` }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		// Revoke the target → removed; a revoke audit event is written.
		await caller.instanceAdmin.revoke({ userId: targetId })
		expect((await caller.instanceAdmin.listManagers()).map((m) => m.userId)).toEqual([managerId])
		const revokeAudit = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.action, 'instanceManager.revoked'),
					eq(instanceAuditLog.targetId, targetId),
				),
			)
		expect(revokeAudit).toHaveLength(1)

		// Last-manager rail: revoking the only remaining manager (self) is rejected.
		await expect(caller.instanceAdmin.revoke({ userId: managerId })).rejects.toMatchObject({
			code: 'BAD_REQUEST',
		})

		// A different, non-manager user is FORBIDDEN on revoke.
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).instanceAdmin.revoke({ userId: managerId }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('instanceAdmin.getTrackerDevice', () => {
	it('returns the most recently seen device; non-managers FORBIDDEN', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()

		// Two devices for one User (phone replaced, tablet alongside): the answer must be
		// what they are on *now*, not whichever row the planner happened to hand back.
		await createCaller(ctx).device.register({
			platform: 'android',
			channel: 'unifiedpush',
			address: `https://ntfy.example.test/up/old-${crypto.randomUUID()}`,
			osVersion: '13',
			appVersion: '1.0.0 (1)',
			deviceModel: 'Pixel 6',
		})
		await createCaller(ctx).device.register({
			platform: 'ios',
			channel: 'apns',
			address: `apns-new-${crypto.randomUUID()}`,
			osVersion: '17.5',
			appVersion: '1.4.0 (28)',
			deviceModel: 'iPhone 15',
		})
		// Age the first one so "most recent" is unambiguous rather than a tie.
		await db
			.update(deviceRegistrations)
			.set({ lastSeenAt: new Date(Date.now() - 86_400_000) })
			.where(eq(deviceRegistrations.deviceModel, 'Pixel 6'))

		// Same guard as the rest of the surface.
		await expect(
			createCaller(ctx).instanceAdmin.getTrackerDevice({ userId }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await db.insert(instanceManagers).values({ userId })
		const device = await createCaller(ctx).instanceAdmin.getTrackerDevice({ userId })

		expect(device).toMatchObject({
			platform: 'ios',
			osVersion: '17.5',
			appVersion: '1.4.0 (28)',
			deviceModel: 'iPhone 15',
		})
	})

	it('returns null for a User with neither a registration nor an uploaded log', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })

		expect(await createCaller(ctx).instanceAdmin.getTrackerDevice({ userId })).toBeNull()
	})

	// The push registry is empty for every Android tester today (the native
	// distributor is unwired), so the strip read "Appareil inconnu" for all of
	// them — while the panel one section below was already showing that same person's
	// uploaded log, which carries its own platform/OS/app context.
	describe('falling back to the diagnostic log', () => {
		async function seedUpload(userId: string, createdAt: Date, appVersion: string) {
			await db.insert(deviceDebugLogs).values({
				id: crypto.randomUUID(),
				userId,
				userLabel: 'Fallback Tester',
				platform: 'android',
				osVersion: '14',
				appVersion,
				fromSeq: 1,
				toSeq: 5,
				log: 'ligne',
				createdAt,
			})
		}

		it('derives the context from the most recent upload when nothing is registered', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			await db.insert(instanceManagers).values({ userId })
			await seedUpload(userId, new Date(Date.now() - 86_400_000), '1.10.0 (40)')
			await seedUpload(userId, new Date(), '1.11.0 (42)')

			const device = await createCaller(ctx).instanceAdmin.getTrackerDevice({ userId })

			expect(device).toMatchObject({
				platform: 'android',
				osVersion: '14',
				appVersion: '1.11.0 (42)',
				// The upload does not capture the hardware model — it must not be guessed.
				deviceModel: null,
				source: 'diagnostic-log',
			})
		})

		// A registration is the stronger source and stays authoritative: the fallback only
		// answers when there is nothing to fall back from.
		it('prefers the push registration when one exists', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			await db.insert(instanceManagers).values({ userId })
			await seedUpload(userId, new Date(), '1.11.0 (42)')
			await createCaller(ctx).device.register({
				platform: 'ios',
				channel: 'apns',
				address: `apns-${crypto.randomUUID()}`,
				osVersion: '17.5',
				appVersion: '1.9.0 (30)',
				deviceModel: 'iPhone 15',
			})

			const device = await createCaller(ctx).instanceAdmin.getTrackerDevice({ userId })

			expect(device).toMatchObject({
				platform: 'ios',
				appVersion: '1.9.0 (30)',
				deviceModel: 'iPhone 15',
				source: 'device-registration',
			})
		})
	})

	// A user-less Tracker (a later possibility) has no User to have registered anything —
	// null without touching the registry, rather than a query that cannot match.
	it('returns null for a user-less Tracker without querying', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })

		expect(await createCaller(ctx).instanceAdmin.getTrackerDevice({ userId: null })).toBeNull()
	})
})

describe('instanceAdmin.listTrackerFrames (raw frame drill-down + audit)', () => {
	async function seedTrackerWithFrames(
		ctx: Context,
		userId: string,
		orgId: string,
		frames: { capturedOffsetSeconds: number; lagSeconds?: number }[],
		opts: { activate?: boolean } = {},
	) {
		const { operation, asset } = await openedOperationWithAssetAs(ctx, orgId)
		if (opts.activate) {
			await createCaller(ctx).operation.update({ id: operation.id, status: 'ACTIVE' })
		}
		await createCaller(ctx).assignment.assign({
			operationId: operation.id,
			userId,
			assetId: asset.id,
		})
		for (const frame of frames) {
			const capturedAt = new Date(Date.now() - frame.capturedOffsetSeconds * 1000)
			const receivedAt = new Date(capturedAt.getTime() + (frame.lagSeconds ?? 0) * 1000)
			await db.insert(positions).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId,
				assetId: asset.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 5,
				capturedAt,
				receivedAt,
			})
		}
		return { operationId: operation.id, assetId: asset.id }
	}

	it('returns a Tracker’s frames within the window, newest-first, paginated, with lag', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		// Three frames inside a 6h window (100/200/300s ago) + one outside it (7h ago).
		const { operationId, assetId } = await seedTrackerWithFrames(ctx, userId, org.id, [
			{ capturedOffsetSeconds: 100, lagSeconds: 3 },
			{ capturedOffsetSeconds: 200, lagSeconds: 5 },
			{ capturedOffsetSeconds: 300, lagSeconds: 1 },
			{ capturedOffsetSeconds: 7 * 3600 },
		])
		await db.insert(instanceManagers).values({ userId })

		const page1 = await createCaller(ctx).instanceAdmin.listTrackerFrames({
			operationId,
			assetId,
			userId,
			...lastHours(6),
			limit: 2,
		})
		expect(page1.rows).toHaveLength(2)
		expect(page1.rows[0]?.lagSeconds).toBeCloseTo(3, 0)
		expect(page1.rows[1]?.lagSeconds).toBeCloseTo(5, 0)
		// Newest capturedAt first.
		expect(page1.rows[0]?.capturedAt.getTime() ?? 0).toBeGreaterThan(
			page1.rows[1]?.capturedAt.getTime() ?? 0,
		)
		expect(page1.nextCursor).not.toBeNull()

		const page2 = await createCaller(ctx).instanceAdmin.listTrackerFrames({
			operationId,
			assetId,
			userId,
			...lastHours(6),
			limit: 2,
			cursor: page1.nextCursor,
		})
		// Only the 300s-ago frame is left inside the window — the 7h-old one is excluded.
		expect(page2.rows).toHaveLength(1)
		expect(page2.rows[0]?.lagSeconds).toBeCloseTo(1, 0)
		expect(page2.nextCursor).toBeNull()
	})

	it('audits the first (cursor-less) page only, not pagination', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operationId, assetId } = await seedTrackerWithFrames(ctx, userId, org.id, [
			{ capturedOffsetSeconds: 10 },
			{ capturedOffsetSeconds: 20 },
			{ capturedOffsetSeconds: 30 },
		])
		await db.insert(instanceManagers).values({ userId })

		const before = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, userId))
		const page1 = await createCaller(ctx).instanceAdmin.listTrackerFrames({
			operationId,
			assetId,
			userId,
			limit: 2,
			...lastHours(6),
		})
		await createCaller(ctx).instanceAdmin.listTrackerFrames({
			operationId,
			assetId,
			userId,
			limit: 2,
			...lastHours(6),
			cursor: page1.nextCursor,
		})
		const after = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, userId))

		// Exactly one new audit row across the two calls (first page only).
		expect(after.length - before.length).toBe(1)
		const entry = after.find((row) => !before.some((b) => b.id === row.id))
		expect(entry?.action).toBe('tracker.rawFrames.viewed')
		expect(entry?.targetId).toBe(userId)
		expect(entry?.metadata).toMatchObject({
			operationId,
			assetId,
			userId,
			// The interval consulted, written as ISO so a reader months later knows
			// exactly what was looked at.
			from: expect.any(String),
			to: expect.any(String),
		})
	})

	it('reaches a non-ACTIVE Operation (no status filter, unlike the freshness list)', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		// activate:false → the Operation stays PREPARING; its frames must still be
		// reachable for post-hoc investigation.
		const { operationId, assetId } = await seedTrackerWithFrames(
			ctx,
			userId,
			org.id,
			[{ capturedOffsetSeconds: 30 }],
			{ activate: false },
		)
		await db.insert(instanceManagers).values({ userId })

		const res = await createCaller(ctx).instanceAdmin.listTrackerFrames({
			operationId,
			assetId,
			userId,
			...lastHours(6),
		})
		expect(res.rows).toHaveLength(1)
	})

	// The window had no upper bound: every read ended at *now*. Reaching a past
	// slot was impossible, which is the whole reason for the interval.
	it('excludes a frame newer than the upper bound', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operationId, assetId } = await seedTrackerWithFrames(ctx, userId, org.id, [
			{ capturedOffsetSeconds: 3 * 3600 },
			{ capturedOffsetSeconds: 30 },
		])
		await db.insert(instanceManagers).values({ userId })

		const res = await createCaller(ctx).instanceAdmin.listTrackerFrames({
			operationId,
			assetId,
			userId,
			from: new Date(Date.now() - 5 * 3_600_000),
			to: new Date(Date.now() - 2 * 3_600_000),
		})

		// Only the 3h-old frame: the 30s-old one is past the upper bound.
		expect(res.rows).toHaveLength(1)
	})

	// Replayed frames (captured during an outage, queued on the device and sent
	// much later) fill the holes and make a Tracker that was in fact silent look like it
	// transmitted continuously.
	describe('instantaneousOnly', () => {
		async function seedMixed(ctx: Context, userId: string, orgId: string) {
			return seedTrackerWithFrames(ctx, userId, orgId, [
				{ capturedOffsetSeconds: 100, lagSeconds: 3 },
				// Exactly at the threshold — the boundary the AC asks for: a frame at
				// `INSTANTANEOUS_FRAME_MAX_LAG_SECONDS` is instantaneous, one second later is
				// not. Derived from the constant rather than written out: it was tightened
				// from 60s to 10s, and a literal here would have turned the boundary case into
				// a case sitting on no boundary at all (which is exactly how it broke).
				{ capturedOffsetSeconds: 200, lagSeconds: INSTANTANEOUS_FRAME_MAX_LAG_SECONDS },
				{ capturedOffsetSeconds: 300, lagSeconds: INSTANTANEOUS_FRAME_MAX_LAG_SECONDS + 1 },
				// Captured during an outage, replayed an hour later.
				{ capturedOffsetSeconds: 400, lagSeconds: 3600 },
			])
		}

		it('keeps only the frames that arrived within the threshold, boundary included', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operationId, assetId } = await seedMixed(ctx, userId, org.id)
			await db.insert(instanceManagers).values({ userId })

			const filtered = await createCaller(ctx).instanceAdmin.listTrackerFrames({
				operationId,
				assetId,
				userId,
				...lastHours(6),
				instantaneousOnly: true,
			})

			// The 3s frame and the one exactly at the threshold; neither the one a second
			// past it nor the replayed one. Sorted numerically, not with the default
			// lexicographic `sort()`, which ordered [3, 10] as [10, 3].
			expect(
				filtered.rows.map((row) => Math.round(row.lagSeconds ?? -1)).sort((a, b) => a - b),
			).toEqual([3, INSTANTANEOUS_FRAME_MAX_LAG_SECONDS])
		})

		it('returns exactly the previous list when unchecked', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operationId, assetId } = await seedMixed(ctx, userId, org.id)
			await db.insert(instanceManagers).values({ userId })

			const all = await createCaller(ctx).instanceAdmin.listTrackerFrames({
				operationId,
				assetId,
				userId,
				...lastHours(6),
			})

			expect(all.rows).toHaveLength(4)
		})

		// The two filters are independent axes and must stay so: the interval says when
		// the position was taken, the flag says how late it arrived.
		it('combines with the interval without either cancelling the other', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operationId, assetId } = await seedMixed(ctx, userId, org.id)
			await db.insert(instanceManagers).values({ userId })

			const res = await createCaller(ctx).instanceAdmin.listTrackerFrames({
				operationId,
				assetId,
				userId,
				// Only the 300s and 400s captures fall in here; both are late.
				from: new Date(Date.now() - 500 * 1000),
				to: new Date(Date.now() - 250 * 1000),
				instantaneousOnly: true,
			})

			expect(res.rows).toHaveLength(0)
		})

		it('records the flag in the audit metadata, without a new action', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const { operationId, assetId } = await seedMixed(ctx, userId, org.id)
			await db.insert(instanceManagers).values({ userId })

			await createCaller(ctx).instanceAdmin.listTrackerFrames({
				operationId,
				assetId,
				userId,
				...lastHours(6),
				instantaneousOnly: true,
			})

			const entries = (
				await db.select().from(instanceAuditLog).where(eq(instanceAuditLog.actorUserId, userId))
			).filter((entry) => entry.action === 'tracker.rawFrames.viewed')
			expect(entries).toHaveLength(1)
			expect(entries[0]?.metadata).toMatchObject({ instantaneousOnly: true })
		})
	})

	it('refuses an inverted interval', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operationId, assetId } = await seedTrackerWithFrames(ctx, userId, org.id, [
			{ capturedOffsetSeconds: 10 },
		])
		await db.insert(instanceManagers).values({ userId })

		await expect(
			createCaller(ctx).instanceAdmin.listTrackerFrames({
				operationId,
				assetId,
				userId,
				from: new Date(),
				to: new Date(Date.now() - 3_600_000),
			}),
		).rejects.toThrow()
	})

	it('FORBIDs a non-Instance-Manager', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operationId, assetId } = await seedTrackerWithFrames(ctx, userId, org.id, [
			{ capturedOffsetSeconds: 10 },
		])
		// No instanceManagers grant for this user.
		await expect(
			createCaller(ctx).instanceAdmin.listTrackerFrames({
				operationId,
				assetId,
				userId,
				...lastHours(6),
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})

describe('instanceAdmin.listAuditLog (audit-log read path)', () => {
	it('reads reverse-chronologically, filters by actor + window, paginates; non-managers FORBIDDEN', async () => {
		const { userId: managerId, ctx } = await signUpAndAuthenticate()
		// A dedicated actor so assertions are scoped to this test's own events (the
		// register is instance-wide and the shared DB accumulates).
		const { userId: actorId } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)

		// Not a manager yet → FORBIDDEN.
		await expect(caller.instanceAdmin.listAuditLog({})).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		await db.insert(instanceManagers).values({ userId: managerId })

		// Three recent events (createdAt now, uuid-v7 ids order the ties), oldest→newest.
		for (const action of ['a.one', 'a.two', 'a.three']) {
			await logInstanceAuditEvent({
				actorUserId: actorId,
				action,
				description: `desc ${action}`,
			})
		}
		// One event well outside a 24h window.
		await db.insert(instanceAuditLog).values({
			id: crypto.randomUUID(),
			actorUserId: actorId,
			action: 'a.old',
			description: 'old event',
			createdAt: new Date(Date.now() - 48 * 3_600_000),
		})

		// Actor-scoped, no window → all four, newest first (reverse-chronological).
		const all = await caller.instanceAdmin.listAuditLog({ actorUserId: actorId })
		expect(all.rows.map((r) => r.action)).toEqual(['a.three', 'a.two', 'a.one', 'a.old'])
		expect(all.rows.every((r) => r.actorUserId === actorId)).toBe(true)
		expect(all.rows[0]?.actorName).toBeTruthy() // joined from users

		// 24h window excludes the 48h-old event.
		const recent = await caller.instanceAdmin.listAuditLog({
			actorUserId: actorId,
			windowHours: 24,
		})
		expect(recent.rows.map((r) => r.action)).toEqual(['a.three', 'a.two', 'a.one'])

		// Keyset pagination over the actor's four events.
		const page1 = await caller.instanceAdmin.listAuditLog({ actorUserId: actorId, limit: 2 })
		expect(page1.rows.map((r) => r.action)).toEqual(['a.three', 'a.two'])
		expect(page1.nextCursor).not.toBeNull()
		const page2 = await caller.instanceAdmin.listAuditLog({
			actorUserId: actorId,
			limit: 2,
			cursor: page1.nextCursor,
		})
		expect(page2.rows.map((r) => r.action)).toEqual(['a.one', 'a.old'])

		// Filtering by a different actor excludes these events.
		const { userId: otherActorId } = await signUpAndAuthenticate()
		const other = await caller.instanceAdmin.listAuditLog({ actorUserId: otherActorId })
		expect(other.rows.every((r) => r.actorUserId === otherActorId)).toBe(true)
		expect(other.rows.map((r) => r.action)).not.toContain('a.three')

		// A non-manager stays FORBIDDEN even with filters.
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).instanceAdmin.listAuditLog({ actorUserId: actorId }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('paginates without dropping rows that share a millisecond (sub-ms cursor precision)', async () => {
		const { userId: managerId, ctx } = await signUpAndAuthenticate()
		const { userId: actorId } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const caller = createCaller(ctx)

		// Three events in the SAME millisecond but distinct microseconds — exactly the
		// case a millisecond-precision cursor floors together, silently dropping the
		// middle row across a page boundary. `created_at` (`now()`) really is
		// microsecond-resolution, so this is a faithful reproduction, inserted as raw
		// timestamptz text since a JS Date could only express milliseconds. Ordered
		// desc → s.c, s.b, s.a.
		const base = '2026-01-01 00:00:00.123'
		for (const [action, micros] of [
			['s.a', '001'],
			['s.b', '002'],
			['s.c', '003'],
		] as const) {
			await pool.query(
				`INSERT INTO instance_audit_log (id, actor_user_id, action, description, created_at)
				 VALUES ($1, $2, $3, $4, $5::timestamptz)`,
				[crypto.randomUUID(), actorId, action, `desc ${action}`, `${base}${micros}+00`],
			)
		}

		const page1 = await caller.instanceAdmin.listAuditLog({ actorUserId: actorId, limit: 2 })
		expect(page1.rows.map((r) => r.action)).toEqual(['s.c', 's.b'])
		expect(page1.nextCursor).not.toBeNull()

		const page2 = await caller.instanceAdmin.listAuditLog({
			actorUserId: actorId,
			limit: 2,
			cursor: page1.nextCursor,
		})
		// The middle-microsecond row (s.a) must survive — not be floored under the cursor.
		expect(page2.rows.map((r) => r.action)).toEqual(['s.a'])

		const all = await caller.instanceAdmin.listAuditLog({ actorUserId: actorId })
		expect(all.rows.map((r) => r.action)).toEqual(['s.c', 's.b', 's.a'])
	})
})

describe('instanceAdmin.countPositionHistory (pre-purge row counts)', () => {
	it('reports the current per-table counts; non-managers FORBIDDEN', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).instanceAdmin.countPositionHistory(),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const [beforePositions] = await db.select({ total: count() }).from(positions)
		const [beforeHistory] = await db.select({ total: count() }).from(assetPositionHistory)
		const [beforeCurrent] = await db.select({ total: count() }).from(assetPositions)

		const counts = await createCaller(managerCtx).instanceAdmin.countPositionHistory()
		expect(counts).toEqual({
			positions: beforePositions?.total ?? 0,
			assetPositionHistory: beforeHistory?.total ?? 0,
			assetPositions: beforeCurrent?.total ?? 0,
		})
	})
})

describe('instanceAdmin.purgeAllPositionHistory (manual, instance-wide purge)', () => {
	// Operation + Asset with one reported, recomputed position — a User Assignment,
	// a raw `positions` row, its `asset_positions` projection and
	// `asset_position_history` trail entry, plus a POI — everything the purge must
	// either empty or leave alone.
	async function seedPositionHistory() {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await openedOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
		await insertAndPublishPosition({
			operationId: operation.id,
			assetId: asset.id,
			userId,
			trackerId: null,
			topicSegment: userId,
			reading: {
				lat: 48.85,
				lon: 2.35,
				accuracy: 10,
				heading: null,
				speed: null,
				batteryLevel: null,
				capturedAt: new Date(),
			},
		})
		// Called directly rather than riding on the MQTT publish, same reasoning as
		// the position-recompute tests above: the assertion shouldn't depend on
		// delivery timing.
		await recomputeAssetPosition(asset.id, operation.id)
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Poste avancé',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		return { ctx, userId, operation, asset, poi }
	}

	it('refuses a non-Instance-Manager caller, leaving every table untouched', async () => {
		const { ctx, asset } = await seedPositionHistory()
		const caller = createCaller(ctx)

		await expect(caller.instanceAdmin.purgeAllPositionHistory()).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		const rows = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(rows.length).toBeGreaterThan(0)
	})

	it('truncates positions/asset_positions/asset_position_history, leaves everything else, and audits the purge with per-table counts', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })

		const { operation, asset, poi } = await seedPositionHistory()

		const [beforePositions] = await db.select({ total: count() }).from(positions)
		const [beforeHistory] = await db.select({ total: count() }).from(assetPositionHistory)
		const [beforeCurrent] = await db.select({ total: count() }).from(assetPositions)
		expect(beforePositions?.total).toBeGreaterThan(0)
		expect(beforeHistory?.total).toBeGreaterThan(0)
		expect(beforeCurrent?.total).toBeGreaterThan(0)

		const result = await createCaller(managerCtx).instanceAdmin.purgeAllPositionHistory()
		expect(result).toEqual({
			positions: beforePositions?.total,
			assetPositionHistory: beforeHistory?.total,
			assetPositions: beforeCurrent?.total,
		})

		expect(await db.select().from(positions)).toEqual([])
		expect(await db.select().from(assetPositionHistory)).toEqual([])
		expect(await db.select().from(assetPositions)).toEqual([])

		// Untouched: POI (business entity, not history), the Asset, and its
		// Assignment — none of these are position history.
		const [poiRow] = await db.select().from(pointsOfInterest).where(eq(pointsOfInterest.id, poi.id))
		expect(poiRow).toBeTruthy()
		const [assetRow] = await db.select().from(assets).where(eq(assets.id, asset.id))
		expect(assetRow).toBeTruthy()
		const assignmentRows = await db
			.select()
			.from(assignments)
			.where(eq(assignments.assetId, asset.id))
		expect(assignmentRows.length).toBeGreaterThan(0)

		// Scoped by actorUserId as well as action: this shared-DB file's earlier runs
		// (or a sibling worktree) may have left other `positionHistory.purged` rows
		// behind — the audit log is deliberately never purged, by any actor.
		const auditRows = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.action, 'positionHistory.purged'),
					eq(instanceAuditLog.actorUserId, managerId),
				),
			)
		expect(auditRows).toHaveLength(1)
		expect(auditRows[0]?.metadata).toMatchObject({
			positionsCount: beforePositions?.total,
			assetPositionHistoryCount: beforeHistory?.total,
			assetPositionsCount: beforeCurrent?.total,
		})

		expect(operation.id).toBeTruthy() // silence unused-var lint on the destructure above
	})

	it('is atomic: a failed audit write rolls back the TRUNCATE too', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { asset } = await seedPositionHistory()

		const auditModule = await import('../instance-audit')
		const spy = vi
			.spyOn(auditModule, 'logInstanceAuditEvent')
			.mockRejectedValueOnce(new Error('simulated audit-sink failure'))

		await expect(createCaller(managerCtx).instanceAdmin.purgeAllPositionHistory()).rejects.toThrow(
			'simulated audit-sink failure',
		)

		const rows = await db.select().from(positions).where(eq(positions.assetId, asset.id))
		expect(rows.length).toBeGreaterThan(0)

		spy.mockRestore()
	})
})

describe('instanceAdmin.getStats (instance-wide counters)', () => {
	it('rejects a non-manager with FORBIDDEN; counter logic itself is covered by instance-stats.integration.test.ts', async () => {
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(createCaller(strangerCtx).instanceAdmin.getStats()).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})
})

describe('instanceAdmin.listOrganizationAdoption ("Adoption par Organisation")', () => {
	it('rejects a non-manager with FORBIDDEN; adoption logic itself is covered by instance-organization-adoption.integration.test.ts', async () => {
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).instanceAdmin.listOrganizationAdoption({ sort: 'risk' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('lets a manager through and applies the requested limit', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })

		const rows = await createCaller(managerCtx).instanceAdmin.listOrganizationAdoption({
			sort: 'risk',
			limit: 3,
		})
		expect(rows.length).toBeLessThanOrEqual(3)
	})
})

describe('instanceAdmin.listUsers (instance-wide User directory)', () => {
	it('finds a user by a partial email match; non-managers are FORBIDDEN', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { userId: targetId, ctx: targetCtx } = await signUpAndAuthenticate()
		const [target] = await db.select().from(users).where(eq(users.id, targetId))
		if (!target) throw new Error('target user row missing')

		// The local part alone (drops "@example.test") — still globally unique
		// (carries the signup's random uuid) but not the full address, matching
		// the AC's "email partiel".
		const localPart = target.email.split('@')[0]
		const { rows } = await createCaller(managerCtx).instanceAdmin.listUsers({
			q: localPart,
			limit: 10,
		})
		expect(rows).toHaveLength(1)
		expect(rows[0]).toMatchObject({ id: targetId, email: target.email })

		await expect(
			createCaller(targetCtx).instanceAdmin.listUsers({ limit: 10 }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('writes no line to instance_audit_log — a directory list names no one consulted', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })

		await createCaller(managerCtx).instanceAdmin.listUsers({ limit: 10 })

		const auditRows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, managerId))
		expect(auditRows).toHaveLength(0)
	})

	// The "Derniers comptes" encart's additive `operationCount`
	// field: "appartenances à des Opérations, tous statuts", batched in one grouped
	// query (instance-users.ts's `operationCountByUserId`) for every row on the
	// page, not one query per row. Three Users sharing a name substring, so a
	// single `q` search returns all three from one `listUsers` call — the same
	// call that has to resolve every one of their counts at once.
	it('operationCount counts every Operation membership for each row, in one batched call', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })

		const suffix = crypto.randomUUID()
		const namePrefix = `OpCount-${suffix}`

		const { userId: noOpUserId } = await signUpAndAuthenticate()
		await db
			.update(users)
			.set({ name: `${namePrefix} Zero` })
			.where(eq(users.id, noOpUserId))

		const { userId: oneOpUserId, ctx: oneOpCtx } = await signUpAndAuthenticate()
		await db
			.update(users)
			.set({ name: `${namePrefix} One` })
			.where(eq(users.id, oneOpUserId))
		const oneOpOrg = await createOrganizationAs(oneOpCtx)
		await createCaller(oneOpCtx).operation.create({
			name: 'Router Test Op',
			owningOrganizationId: oneOpOrg.id,
			type: 'REAL',
		})

		const { userId: twoOpsUserId, ctx: twoOpsCtx } = await signUpAndAuthenticate()
		await db
			.update(users)
			.set({ name: `${namePrefix} Two` })
			.where(eq(users.id, twoOpsUserId))
		const twoOpsOrg = await createOrganizationAs(twoOpsCtx)
		await createCaller(twoOpsCtx).operation.create({
			name: 'Router Test Op A',
			owningOrganizationId: twoOpsOrg.id,
			type: 'REAL',
		})
		await createCaller(twoOpsCtx).operation.create({
			name: 'Router Test Op B',
			owningOrganizationId: twoOpsOrg.id,
			type: 'REAL',
		})

		const { rows } = await createCaller(managerCtx).instanceAdmin.listUsers({
			q: namePrefix,
			limit: 10,
		})
		expect(rows).toHaveLength(3)
		expect(rows.find((row) => row.id === noOpUserId)).toMatchObject({ operationCount: 0 })
		expect(rows.find((row) => row.id === oneOpUserId)).toMatchObject({ operationCount: 1 })
		expect(rows.find((row) => row.id === twoOpsUserId)).toMatchObject({ operationCount: 2 })
	})
})

describe('instanceAdmin.getUser (the detail record, audited once per opening)', () => {
	it('shows every Organization with the role held in it, and every Operation with its role', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })

		const { userId: targetId, ctx: targetCtx } = await signUpAndAuthenticate()
		// operation.create/organization.create both make their caller ADMIN of
		// what they just created (existing precedent throughout this suite).
		const ownOrg = await createOrganizationAs(targetCtx)
		const { operation } = await openedOperationWithAssetAs(targetCtx, ownOrg.id)

		const { ctx: otherCreatorCtx } = await signUpAndAuthenticate()
		const otherOrg = await createOrganizationAs(otherCreatorCtx)
		await addOrganizationMember(otherOrg.betterAuthOrganizationId, targetId, 'MEMBER')

		const record = await createCaller(managerCtx).instanceAdmin.getUser({ userId: targetId })
		expect(record).not.toBeNull()
		expect(record?.organizations).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ id: ownOrg.id, role: 'ADMIN' }),
				expect.objectContaining({ id: otherOrg.id, role: 'MEMBER' }),
			]),
		)
		expect(record?.operations).toEqual(
			expect.arrayContaining([expect.objectContaining({ id: operation.id, role: 'ADMIN' })]),
		)
	})

	it('FORBIDs a non-Instance-Manager', async () => {
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const { userId: targetId } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).instanceAdmin.getUser({ userId: targetId }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('returns null for an unknown userId, auditing nothing', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })

		const record = await createCaller(managerCtx).instanceAdmin.getUser({
			userId: crypto.randomUUID(),
		})
		expect(record).toBeNull()

		const auditRows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, managerId))
		expect(auditRows).toHaveLength(0)
	})

	it('writes exactly one audit line per opening, carrying the person consulted and metadata.origin', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { userId: targetId } = await signUpAndAuthenticate()

		await createCaller(managerCtx).instanceAdmin.getUser({ userId: targetId })
		// Pagination isn't in play here (getUser has none), but the AC is explicit
		// that re-opening is a second consultation, not a page turn — a second call
		// must audit again.
		await createCaller(managerCtx).instanceAdmin.getUser({ userId: targetId })

		const auditRows = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(eq(instanceAuditLog.actorUserId, managerId), eq(instanceAuditLog.targetId, targetId)),
			)
			.orderBy(instanceAuditLog.createdAt)
		expect(auditRows).toHaveLength(2)
		expect(auditRows[0]?.action).toBe('instanceUser.viewed')
		expect(auditRows[0]?.targetType).toBe('user')
		expect((auditRows[0]?.metadata as { origin?: string } | null)?.origin).toBeDefined()
	})

	it('is fail-closed: a failed audit write serves no record', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { userId: targetId } = await signUpAndAuthenticate()

		const auditModule = await import('../instance-audit')
		const spy = vi
			.spyOn(auditModule, 'logInstanceAuditEvent')
			.mockRejectedValueOnce(new Error('simulated audit-sink failure'))

		await expect(
			createCaller(managerCtx).instanceAdmin.getUser({ userId: targetId }),
		).rejects.toThrow('simulated audit-sink failure')

		spy.mockRestore()
	})
})

describe('instanceAdmin.listOperations (instance-wide Operation list)', () => {
	it('rejects a non-manager with FORBIDDEN; list/filter logic is covered by instance-operations.integration.test.ts', async () => {
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).instanceAdmin.listOperations({ limit: 10 }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('writes no line to instance_audit_log — counters and a status name no one', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })

		await createCaller(managerCtx).instanceAdmin.listOperations({ limit: 10 })

		const auditRows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, managerId))
		expect(auditRows).toHaveLength(0)
	})
})

describe('instanceAdmin.listOrganizations (Organization filter options)', () => {
	it('rejects a non-manager with FORBIDDEN; listing logic is covered by instance-operations.integration.test.ts', async () => {
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(createCaller(strangerCtx).instanceAdmin.listOrganizations()).rejects.toMatchObject(
			{ code: 'FORBIDDEN' },
		)
	})
})

describe('instanceAdmin.getOperation (Operation detail record, structural, unaudited)', () => {
	it('rejects a non-manager with FORBIDDEN; detail-record composition is covered by instance-operations.integration.test.ts', async () => {
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const { operation } = await openedOperationWithAssetAs(creatorCtx, org.id)

		await expect(
			createCaller(strangerCtx).instanceAdmin.getOperation({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('writes no line to instance_audit_log — a membership/Asset roster is structural, not the Journal', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)
		const { operation } = await openedOperationWithAssetAs(creatorCtx, org.id)

		await createCaller(managerCtx).instanceAdmin.getOperation({ operationId: operation.id })

		const auditRows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, managerId))
		expect(auditRows).toHaveLength(0)
	})
})

describe('instanceAdmin.getOrganization (Organization detail record, structural, unaudited)', () => {
	it('rejects a non-manager with FORBIDDEN; detail-record composition is covered by instance-organizations.integration.test.ts', async () => {
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)

		await expect(
			createCaller(strangerCtx).instanceAdmin.getOrganization({ organizationId: org.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('writes no line to instance_audit_log — a members/owned-Operations roster is structural, not the Journal', async () => {
		const { userId: managerId, ctx: managerCtx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId: managerId })
		const { ctx: creatorCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(creatorCtx)

		await createCaller(managerCtx).instanceAdmin.getOrganization({ organizationId: org.id })

		const auditRows = await db
			.select()
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.actorUserId, managerId))
		expect(auditRows).toHaveLength(0)
	})
})
