import { assetPositions, db, eq, instanceStatsSnapshots, pool } from '@faufil/db'
import { STALE_AFTER_MS } from '@faufil/domain'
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

		// One Organization, one User and one Operation were created inside this test, in the window.
		expect(after.organizations.createdLast30Days - before.organizations.createdLast30Days).toBe(1)
		expect(after.users.createdLast30Days - before.users.createdLast30Days).toBe(1)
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
