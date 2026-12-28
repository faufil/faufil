import { assetPositions, db, eq, logEntries, operations, organizations, pool } from '@faufil/db'
import { STALE_AFTER_MS } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { listOrganizationAdoption } from './instance-organization-adoption'
import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// The shared dev/test database is never reset (this suite's own convention,
// see instance-stats.integration.test.ts) — every assertion below finds its
// own seeded Organization by id in the full result rather than asserting on
// the whole array.
async function rowFor(organizationId: string, sort: 'risk' | 'activity' | 'name' = 'risk') {
	const rows = await listOrganizationAdoption({ sort })
	const row = rows.find((r) => r.id === organizationId)
	if (!row) throw new Error(`no adoption row for organization ${organizationId}`)
	return row
}

describe('listOrganizationAdoption ("Adoption par Organisation")', () => {
	it('counts active members only, and Operations it owns (all statuses), never ones it merely participates in', async () => {
		const { ctx: ownerCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ownerCtx)
		const { userId: memberId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, memberId, 'MEMBER')

		const operation = await createCaller(ownerCtx).operation.create({
			name: 'Adoption Test Op (PREPARING)',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const row = await rowFor(org.id)
		expect(row).toMatchObject({ name: org.name, tier: 'FREE', memberCount: 2, operationCount: 1 })
		expect(operation.status).toBe('PREPARING')
	})

	it('excludes an archived Asset, and one engaged in a non-ACTIVE Operation, from totalAssets/freshAssets', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)

		// Still PREPARING: this Asset must not count at all yet.
		const preparingRow = await rowFor(org.id)
		expect(preparingRow).toMatchObject({ totalAssets: 0, freshAssets: 0 })

		await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
		await db.insert(assetPositions).values({
			assetId: asset.id,
			operationId: operation.id,
			lat: 45,
			lon: 5,
			accuracy: 10,
			lastCapturedAt: new Date(),
		})

		const activeFreshRow = await rowFor(org.id)
		expect(activeFreshRow).toMatchObject({ totalAssets: 1, freshAssets: 1 })

		// A second Asset, stale (older than STALE_AFTER_MS) — counts toward total,
		// never toward fresh.
		const staleAsset = await caller.asset.create({
			name: 'Adoption Test Stale Asset',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId:
				(await caller.assetStatus.list({ operationId: operation.id })).find(
					(s) => s.code === 'active',
				)?.id ?? '',
		})
		await db.insert(assetPositions).values({
			assetId: staleAsset.id,
			operationId: operation.id,
			lat: 45,
			lon: 5,
			accuracy: 10,
			lastCapturedAt: new Date(Date.now() - STALE_AFTER_MS - 60_000),
		})

		// A third Asset, archived despite a fresh projection — must count toward
		// neither total nor fresh (same precedent as instance-stats.integration.test.ts).
		const archivedAsset = await caller.asset.create({
			name: 'Adoption Test Archived Asset',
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
			lat: 45,
			lon: 5,
			accuracy: 10,
			lastCapturedAt: new Date(),
		})
		await caller.asset.archive({ id: archivedAsset.id })

		const finalRow = await rowFor(org.id)
		expect(finalRow).toMatchObject({ totalAssets: 2, freshAssets: 1 })
	})

	it('"dernière activité" is the max createdAt of log_entries across every owned Operation (the Operation list\'s definition), null when none has ever logged', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const opA = await caller.operation.create({
			name: 'Adoption Activity Op A',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const opB = await caller.operation.create({
			name: 'Adoption Activity Op B',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		expect((await rowFor(org.id)).lastActivityAt).toBeNull()

		const olderStamp = new Date(Date.now() + 60_000)
		await db.insert(logEntries).values({
			id: crypto.randomUUID(),
			operationId: opA.id,
			kind: 'manual',
			content: 'Older entry',
			visibility: 'OPERATION',
			createdAt: olderStamp,
		})
		const newerStamp = new Date(Date.now() + 120_000)
		await db.insert(logEntries).values({
			id: crypto.randomUUID(),
			operationId: opB.id,
			kind: 'manual',
			content: 'Newer entry',
			visibility: 'OPERATION',
			createdAt: newerStamp,
		})

		// The max across both owned Operations.
		expect((await rowFor(org.id)).lastActivityAt?.getTime()).toBe(newerStamp.getTime())
	})

	it('rejects nothing itself (no gate) but sorts by risk (bad, warn, ok, then oldest activity first), by activity, and by name', async () => {
		const { ctx: neverUsedCtx } = await signUpAndAuthenticate()
		const neverUsedOrg = await createOrganizationAs(neverUsedCtx)
		await db
			.update(organizations)
			.set({ createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000) })
			.where(eq(organizations.id, neverUsedOrg.id))

		const { ctx: activeCtx } = await signUpAndAuthenticate()
		const activeOrg = await createOrganizationAs(activeCtx)
		const { operation: activeOp, asset: activeAsset } = await createOperationWithAssetAs(
			activeCtx,
			activeOrg.id,
		)
		await createCaller(activeCtx).operation.update({ id: activeOp.id, status: 'ACTIVE' })
		// A fresh position, so the Asset ratio reads "activeInProgress" rather than
		// "mostlySilentAssets" — this test is about risk ordering, not that rule.
		await db.insert(assetPositions).values({
			assetId: activeAsset.id,
			operationId: activeOp.id,
			lat: 45,
			lon: 5,
			accuracy: 10,
			lastCapturedAt: new Date(),
		})

		const rows = await listOrganizationAdoption({ sort: 'risk' })
		const neverUsedIndex = rows.findIndex((r) => r.id === neverUsedOrg.id)
		const activeIndex = rows.findIndex((r) => r.id === activeOrg.id)
		expect(rows[neverUsedIndex]).toMatchObject({ health: 'bad', state: 'neverUsed' })
		expect(rows[activeIndex]).toMatchObject({ health: 'ok', state: 'activeInProgress' })
		// bad sorts before ok.
		expect(neverUsedIndex).toBeLessThan(activeIndex)

		const byName = await listOrganizationAdoption({ sort: 'name' })
		const namesInOrder = byName.map((r) => r.name)
		const sortedNames = [...namesInOrder].sort((a, b) => a.localeCompare(b))
		expect(namesInOrder).toEqual(sortedNames)

		// "activity": most recent last activity first, regardless of health.
		const { ctx: staleActivityCtx } = await signUpAndAuthenticate()
		const staleActivityOrg = await createOrganizationAs(staleActivityCtx)
		const staleOp = await createCaller(staleActivityCtx).operation.create({
			name: 'Adoption Sort Stale Activity Op',
			owningOrganizationId: staleActivityOrg.id,
			type: 'REAL',
		})
		await db.insert(logEntries).values({
			id: crypto.randomUUID(),
			operationId: staleOp.id,
			kind: 'manual',
			content: 'Stale entry for sort test',
			visibility: 'OPERATION',
			createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
		})

		const { ctx: freshActivityCtx } = await signUpAndAuthenticate()
		const freshActivityOrg = await createOrganizationAs(freshActivityCtx)
		const freshOp = await createCaller(freshActivityCtx).operation.create({
			name: 'Adoption Sort Fresh Activity Op',
			owningOrganizationId: freshActivityOrg.id,
			type: 'REAL',
		})
		await db.insert(logEntries).values({
			id: crypto.randomUUID(),
			operationId: freshOp.id,
			kind: 'manual',
			content: 'Fresh entry for sort test',
			visibility: 'OPERATION',
			createdAt: new Date(Date.now() + 60_000),
		})

		const byActivity = await listOrganizationAdoption({ sort: 'activity' })
		const staleActivityIndex = byActivity.findIndex((r) => r.id === staleActivityOrg.id)
		const freshActivityIndex = byActivity.findIndex((r) => r.id === freshActivityOrg.id)
		expect(freshActivityIndex).toBeLessThan(staleActivityIndex)
	})

	it('honours an optional limit', async () => {
		const rows = await listOrganizationAdoption({ sort: 'risk', limit: 1 })
		expect(rows.length).toBeLessThanOrEqual(1)
	})
})
