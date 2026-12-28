import {
	and,
	assetPositions,
	assetTypes,
	assets,
	db,
	eq,
	operationOrganizations,
	operations,
	organizationAuditLog,
	poiAssignments,
	pool,
} from '@faufil/db'
import { type AssetTypeProfile, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const MINUTE = 60_000
const DEFAULTS = { estimateVehicleMinutes: null, estimatePedestrianMinutes: null }

async function setUp(profile: AssetTypeProfile = 'pedestrian') {
	const { ctx, userId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	await db.update(assetTypes).set({ profile }).where(eq(assetTypes.id, asset.assetTypeId))
	return { ctx, userId, org, caller: createCaller(ctx), operation, asset }
}

async function placeAsset(operationId: string, assetId: string, minutesAgo: number) {
	await db.insert(assetPositions).values({
		assetId,
		operationId,
		lat: 48.85,
		lon: 2.35,
		accuracy: 5,
		speed: 1.5,
		lastCapturedAt: new Date(Date.now() - minutesAgo * MINUTE),
	})
}

describe('organization.positionEstimatePolicy', () => {
	it('starts at null for both, and the Operation gets 60 and 180', async () => {
		const { caller, org, operation } = await setUp()
		expect(await caller.organization.positionEstimatePolicy({ id: org.id })).toEqual(DEFAULTS)
		expect(await caller.position.estimateMinutes({ operationId: operation.id })).toEqual({
			vehicleMinutes: 60,
			pedestrianMinutes: 180,
		})
	})

	it('is null for someone who cannot read the Organisation', async () => {
		const { org } = await setUp()
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()
		expect(
			await createCaller(outsiderCtx).organization.positionEstimatePolicy({ id: org.id }),
		).toBeNull()
	})
})

describe('organization.updatePositionEstimatePolicy', () => {
	it('lets an Admin set both values, then reset them to null', async () => {
		const { caller, org, operation } = await setUp()
		const set = { id: org.id, estimateVehicleMinutes: 20, estimatePedestrianMinutes: 30 }
		expect(await caller.organization.updatePositionEstimatePolicy(set)).toEqual({
			estimateVehicleMinutes: 20,
			estimatePedestrianMinutes: 30,
		})
		expect(await caller.position.estimateMinutes({ operationId: operation.id })).toEqual({
			vehicleMinutes: 20,
			pedestrianMinutes: 30,
		})
		await caller.organization.updatePositionEstimatePolicy({ id: org.id, ...DEFAULTS })
		expect(await caller.organization.positionEstimatePolicy({ id: org.id })).toEqual(DEFAULTS)
	})

	it('refuses an Editor and a Member, who still read the values', async () => {
		const { org } = await setUp()
		for (const role of ['EDITOR', 'MEMBER'] as const) {
			const { ctx, userId } = await signUpAndAuthenticate()
			await addOrganizationMember(org.betterAuthOrganizationId, userId, role)
			const caller = createCaller(ctx)
			await expect(
				caller.organization.updatePositionEstimatePolicy({
					id: org.id,
					estimateVehicleMinutes: 20,
					estimatePedestrianMinutes: null,
				}),
			).rejects.toMatchObject({ code: 'FORBIDDEN' })
			expect(await caller.organization.positionEstimatePolicy({ id: org.id })).toEqual(DEFAULTS)
		}
	})

	it('refuses values outside 5 to 60 for vehicles and 5 to 300 on foot', async () => {
		const { caller, org } = await setUp()
		const outOfBounds = [
			{ estimateVehicleMinutes: 4, estimatePedestrianMinutes: null },
			{ estimateVehicleMinutes: 61, estimatePedestrianMinutes: null },
			{ estimateVehicleMinutes: null, estimatePedestrianMinutes: 4 },
			{ estimateVehicleMinutes: null, estimatePedestrianMinutes: 301 },
		]
		for (const values of outOfBounds) {
			await expect(
				caller.organization.updatePositionEstimatePolicy({ id: org.id, ...values }),
			).rejects.toMatchObject({ code: 'BAD_REQUEST' })
		}
		expect(await caller.organization.positionEstimatePolicy({ id: org.id })).toEqual(DEFAULTS)
	})

	it('writes the old and new values in the audit log, once per real change', async () => {
		const { caller, org, userId } = await setUp()
		const input = { id: org.id, estimateVehicleMinutes: null, estimatePedestrianMinutes: 30 }
		await caller.organization.updatePositionEstimatePolicy(input)
		await caller.organization.updatePositionEstimatePolicy(input)
		const rows = await db
			.select()
			.from(organizationAuditLog)
			.where(
				and(
					eq(organizationAuditLog.organizationId, org.id),
					eq(organizationAuditLog.action, 'POSITION_ESTIMATE_POLICY_UPDATED'),
				),
			)
		expect(rows).toHaveLength(1)
		expect(rows[0]?.actorUserId).toBe(userId)
		expect(rows[0]?.description).toBe(
			'Durée de la Position estimée modifiée : à pied par défaut → 30 min',
		)
	})
})

describe('the owning Organisation durations stop the estimate', () => {
	it('gives no zone to a pedestrian at minute 31 when set to 30', async () => {
		const { caller, org, operation, asset } = await setUp('pedestrian')
		const query = { operationId: operation.id, assetId: asset.id }
		await placeAsset(operation.id, asset.id, 31)
		expect((await caller.routing.reachableArea(query)).status).not.toBe('none')
		await caller.organization.updatePositionEstimatePolicy({
			id: org.id,
			estimateVehicleMinutes: null,
			estimatePedestrianMinutes: 30,
		})
		expect(await caller.routing.reachableArea(query)).toEqual({ status: 'none' })
	})

	it('leaves out of the average speeds a dispatched pedestrian past the duration', async () => {
		const { ctx, caller, org, operation, asset } = await setUp('pedestrian')
		const poi = await caller.poi.create({
			operationId: operation.id,
			name: 'Point de rendez-vous',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			lat: 49,
			lon: 2.35,
		})
		await db.insert(poiAssignments).values({
			id: generateId(),
			operationId: operation.id,
			poiId: poi.id,
			assetId: asset.id,
			startedAt: new Date(Date.now() - 60 * MINUTE),
		})
		await placeAsset(operation.id, asset.id, 31)
		expect(await caller.position.listAverageSpeeds({ operationId: operation.id })).toHaveLength(1)
		await caller.organization.updatePositionEstimatePolicy({
			id: org.id,
			estimateVehicleMinutes: null,
			estimatePedestrianMinutes: 30,
		})
		expect(await caller.position.listAverageSpeeds({ operationId: operation.id })).toEqual([])
	})

	it('applies the owner durations to a Moyen of another Organisation of a shared Operation', async () => {
		const { caller, org, operation, asset } = await setUp('pedestrian')
		const { ctx: otherCtx } = await signUpAndAuthenticate()
		const other = await createOrganizationAs(otherCtx)
		await db.insert(operationOrganizations).values({
			id: generateId(),
			operationId: operation.id,
			organizationId: other.id,
		})
		await db.update(assets).set({ organizationId: other.id }).where(eq(assets.id, asset.id))
		// The other Organisation keeps the defaults (180 on foot); the owner sets 30.
		await caller.organization.updatePositionEstimatePolicy({
			id: org.id,
			estimateVehicleMinutes: null,
			estimatePedestrianMinutes: 30,
		})
		await placeAsset(operation.id, asset.id, 31)
		expect(
			await caller.routing.reachableArea({ operationId: operation.id, assetId: asset.id }),
		).toEqual({ status: 'none' })
	})

	it('falls back to the defaults for an Operation without an owner', async () => {
		const { caller, org, operation } = await setUp()
		await caller.organization.updatePositionEstimatePolicy({
			id: org.id,
			estimateVehicleMinutes: 10,
			estimatePedestrianMinutes: 10,
		})
		await db
			.update(operations)
			.set({ owningOrganizationId: null })
			.where(eq(operations.id, operation.id))
		expect(await caller.position.estimateMinutes({ operationId: operation.id })).toEqual({
			vehicleMinutes: 60,
			pedestrianMinutes: 180,
		})
	})
})
