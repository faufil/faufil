import { assetPositions, db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// A crew member on `asset`, plus a second Moyen of the same Operation to send them to.
async function setUp() {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)
	const adminCaller = createCaller(adminCtx)
	const target = await adminCaller.asset.create({
		name: 'VSAV 2',
		assetTypeId: await defaultAssetTypeId(adminCtx, operation.id),
		organizationId: org.id,
		operationId: operation.id,
		statusId: asset.statusId,
	})
	const { userId: crewUserId, ctx: crewCtx } = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId: operation.id,
		userId: crewUserId,
		organizationId: org.id,
		role: 'MEMBER',
	})
	await adminCaller.assignment.assign({
		operationId: operation.id,
		userId: crewUserId,
		assetId: asset.id,
	})
	return { adminCtx, adminCaller, crewCaller: createCaller(crewCtx), operation, asset, target }
}

describe('poiAssignment.myCurrentTargetAsset', () => {
	it('returns the Moyen to join with its last position, and myCurrent stays null', async () => {
		const { adminCaller, crewCaller, operation, asset, target } = await setUp()
		const capturedAt = new Date('2026-12-27T10:00:00Z')
		await db.insert(assetPositions).values({
			assetId: target.id,
			operationId: operation.id,
			lat: 45.1,
			lon: 5.7,
			lastCapturedAt: capturedAt,
		})
		expect(
			await crewCaller.poiAssignment.myCurrentTargetAsset({ operationId: operation.id }),
		).toBeNull()

		const dispatch = await adminCaller.poiAssignment.assign({
			targetAssetId: target.id,
			assetId: asset.id,
		})
		const current = await crewCaller.poiAssignment.myCurrentTargetAsset({
			operationId: operation.id,
		})
		expect(current).toMatchObject({
			id: dispatch.id,
			assetId: asset.id,
			targetAssetId: target.id,
			targetAssetName: 'VSAV 2',
			lat: 45.1,
			lon: 5.7,
			lastCapturedAt: capturedAt,
		})
		expect(typeof current?.icon).toBe('string')
		expect(typeof current?.color).toBe('string')
		expect(current?.targetAssetTypeName.length).toBeGreaterThan(0)
		// Installed apps read `myCurrent` as a POI: it keeps leaving this dispatch out.
		expect(await crewCaller.poiAssignment.myCurrent({ operationId: operation.id })).toBeNull()
	})

	it('gives a null position when the Moyen never sent one', async () => {
		const { adminCaller, crewCaller, operation, asset, target } = await setUp()
		await adminCaller.poiAssignment.assign({ targetAssetId: target.id, assetId: asset.id })

		const current = await crewCaller.poiAssignment.myCurrentTargetAsset({
			operationId: operation.id,
		})
		expect(current).toMatchObject({ lat: null, lon: null, lastCapturedAt: null })
	})

	it('returns null for a dispatch to a POI, and once the dispatch ends', async () => {
		const { adminCtx, adminCaller, crewCaller, operation, asset, target } = await setUp()
		const poi = await adminCaller.poi.create({
			operationId: operation.id,
			name: 'Poste',
			poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
			lat: 48.85,
			lon: 2.35,
		})
		await adminCaller.poiAssignment.assign({ poiId: poi.id, assetId: asset.id })
		expect(
			await crewCaller.poiAssignment.myCurrentTargetAsset({ operationId: operation.id }),
		).toBeNull()

		const dispatch = await adminCaller.poiAssignment.assign({
			targetAssetId: target.id,
			assetId: asset.id,
		})
		await adminCaller.poiAssignment.unassign({ id: dispatch.id })
		expect(
			await crewCaller.poiAssignment.myCurrentTargetAsset({ operationId: operation.id }),
		).toBeNull()
	})

	it('returns null to someone with no Moyen', async () => {
		const { adminCaller, operation, asset, target } = await setUp()
		await adminCaller.poiAssignment.assign({ targetAssetId: target.id, assetId: asset.id })
		expect(
			await adminCaller.poiAssignment.myCurrentTargetAsset({ operationId: operation.id }),
		).toBeNull()
	})
})
