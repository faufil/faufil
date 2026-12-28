import { assetPositions, db, eq, instanceStatsSnapshots, pool } from '@faufil/db'
import { STALE_AFTER_MS, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { captureInstanceStatsSnapshot, getInstanceStats } from './instance-stats'
import { insertAndPublishPosition } from './position-ingest'
import { recomputeAssetPosition } from './realtime'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('getInstanceStats (instance-wide counters)', () => {
	it('reports the five counter families as deltas over a known seed, honouring the freshness threshold', async () => {
		// Deltas against a never-reset database, both read at the same `now`: otherwise
		// another file's Moyen going stale in between cancels this one.
		const now = new Date()
		const before = await getInstanceStats(now)

		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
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
		await recomputeAssetPosition(asset.id, operation.id)

		// A second Asset whose current-state projection is deliberately older than
		// STALE_AFTER_MS — must swell `assets.total` but never `assets.fresh`.
		const staleAsset = await caller.asset.create({
			name: 'Ambulance 2 (stale)',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId:
				(await caller.assetStatus.list({ operationId: operation.id })).find(
					(s) => s.code === 'active',
				)?.id ?? '',
		})
		const staleCapturedAt = new Date(Date.now() - STALE_AFTER_MS - 60_000)
		await db.insert(assetPositions).values({
			assetId: staleAsset.id,
			operationId: operation.id,
			lat: 48.86,
			lon: 2.36,
			accuracy: 10,
			lastCapturedAt: staleCapturedAt,
		})

		// A third Asset, archived despite carrying a *fresh* projection — must
		// swell neither `assets.total` nor `assets.fresh`: archiving already dropped it
		// from the active Moyen list everywhere else in the app.
		const archivedAsset = await caller.asset.create({
			name: 'Ambulance 3 (archived)',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId:
				(await caller.assetStatus.list({ operationId: operation.id })).find(
					(s) => s.code === 'active',
				)?.id ?? '',
		})
		await db.insert(assetPositions).values({
			assetId: archivedAsset.id,
			operationId: operation.id,
			lat: 48.87,
			lon: 2.37,
			accuracy: 10,
			lastCapturedAt: new Date(),
		})
		await caller.asset.archive({ id: archivedAsset.id })

		const after = await getInstanceStats(now)

		expect(after.users.total - before.users.total).toBe(1)
		expect(after.users.active - before.users.active).toBe(1)
		expect(after.sessions.open - before.sessions.open).toBe(1)
		expect(after.organizations.total - before.organizations.total).toBe(1)
		expect(after.organizations.byTier.FREE - before.organizations.byTier.FREE).toBe(1)
		expect(after.organizations.byTier.PAID).toBe(before.organizations.byTier.PAID)
		expect(after.operations.byStatus.ACTIVE - before.operations.byStatus.ACTIVE).toBe(1)
		// Three Assets created (fresh, stale, archived-and-fresh): the two non-archived count.
		expect(after.assets.total - before.assets.total).toBe(2)
		// Only the freshly recomputed, non-archived Asset counts — the stale one and
		// the archived-despite-fresh one must not.
		expect(after.assets.fresh - before.assets.fresh).toBe(1)

		// The cumulative series' last point (today) and the
		// trailing-30-day count both move by the same delta as the flat total above:
		// one Organization and one User were created inside this test, today, inside
		// the window.
		expect(
			(after.organizations.series.at(-1)?.value ?? 0) -
				(before.organizations.series.at(-1)?.value ?? 0),
		).toBe(1)
		expect(after.organizations.createdLast30Days - before.organizations.createdLast30Days).toBe(1)
		expect((after.users.series.at(-1)?.value ?? 0) - (before.users.series.at(-1)?.value ?? 0)).toBe(
			1,
		)
		expect(after.users.createdLast30Days - before.users.createdLast30Days).toBe(1)
		expect(
			(after.operations.series.at(-1)?.value ?? 0) - (before.operations.series.at(-1)?.value ?? 0),
		).toBe(1)
		expect(after.operations.createdLast30Days - before.operations.createdLast30Days).toBe(1)
	})
})

describe('captureInstanceStatsSnapshot', () => {
	it('persists the counters getInstanceStats reports at the same instant, as one row', async () => {
		const now = new Date()
		await signUpAndAuthenticate()
		const counters = await getInstanceStats(now)

		await captureInstanceStatsSnapshot(now)

		const [row] = await db
			.select()
			.from(instanceStatsSnapshots)
			.where(eq(instanceStatsSnapshots.capturedAt, now))
		expect(row).toBeDefined()
		expect(row?.usersTotal).toBe(counters.users.total)
		expect(row?.usersActive).toBe(counters.users.active)
		expect(row?.organizationsTotal).toBe(counters.organizations.total)
		expect(row?.organizationsFree).toBe(counters.organizations.byTier.FREE)
		expect(row?.organizationsPaid).toBe(counters.organizations.byTier.PAID)
		expect(row?.operationsPreparing).toBe(counters.operations.byStatus.PREPARING)
		expect(row?.operationsActive).toBe(counters.operations.byStatus.ACTIVE)
		expect(row?.operationsClosed).toBe(counters.operations.byStatus.CLOSED)
		expect(row?.assetsTotal).toBe(counters.assets.total)
		expect(row?.assetsFresh).toBe(counters.assets.fresh)
		expect(row?.sessionsOpen).toBe(counters.sessions.open)
	})
})

describe('getInstanceStats assets.freshSeries', () => {
	it("takes today's maximum across every snapshot captured today", async () => {
		const now = new Date()
		// A deliberately unrealistic value — no seeded dataset will ever reach it —
		// so this snapshot is guaranteed to be today's max regardless of whatever
		// other hourly snapshots already exist in the shared dev database.
		await db.insert(instanceStatsSnapshots).values({
			id: generateId(),
			capturedAt: now,
			usersTotal: 0,
			usersActive: 0,
			organizationsTotal: 0,
			organizationsFree: 0,
			organizationsPaid: 0,
			operationsPreparing: 0,
			operationsActive: 0,
			operationsClosed: 0,
			assetsTotal: 999_999,
			assetsFresh: 999_999,
			sessionsOpen: 0,
		})

		const stats = await getInstanceStats(now)

		expect(stats.assets.freshSeries.at(-1)?.value).toBe(999_999)
	})

	it('leaves a day with no snapshot as null (delegates to computeMaxDailySeries, tested standalone)', async () => {
		const stats = await getInstanceStats()
		// The window's very first day is 29 days in the past — no CronJob run in this
		// dev database plausibly reaches that far back, so it stays an unfilled gap.
		expect(stats.assets.freshSeries[0]?.value).toBeNull()
	})
})
