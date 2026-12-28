// Split from poi-assignment.integration.test.ts (the same split
// poi-assignment-routing.integration.test.ts already took) — this file's own
// `poiAssignment.placeAndDispatch` suite pushed the shared file past its
// filesize-baseline entry; the routing-only split alongside it already established the
// pattern of one file per router feature area.
import { db, eq, operationMembers, pointsOfInterest, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	defaultPoiTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('poiAssignment.placeAndDispatch', () => {
	it('creates one temporary POI and dispatches every listed Asset to it', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset: asset1 } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const asset2 = await caller.asset.create({
			name: 'Ambulance 2',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: asset1.statusId,
		})

		const result = await caller.poiAssignment.placeAndDispatch({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			name: 'Destination',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			assetIds: [asset1.id, asset2.id],
		})

		expect(result.poi.name).toBe('Destination')
		expect(result.assignments).toHaveLength(2)
		expect(result.assignments.map((a) => a.assetId).sort()).toEqual([asset1.id, asset2.id].sort())
		expect(result.assignments.every((a) => a.endedAt === null)).toBe(true)

		const [poiRow] = await db
			.select()
			.from(pointsOfInterest)
			.where(eq(pointsOfInterest.id, result.poi.id))
		expect(poiRow?.temporary).toBe(true)

		// Only one POI exists for this Operation, and it's visible while dispatched.
		const listed = await caller.poi.list({ operationId: operation.id })
		expect(listed.filter((p) => p.name === 'Destination')).toHaveLength(1)

		// The mission-lifecycle transition fires per dispatched Asset,
		// same as `assign`'s own tail.
		const statuses = await caller.assetStatus.list({ operationId: operation.id })
		const enRouteId = statuses.find((s) => s.code === 'en_route')?.id
		const refreshed = await caller.asset.list({ operationId: operation.id })
		for (const assetId of [asset1.id, asset2.id]) {
			expect(refreshed.find((a) => a.id === assetId)?.statusId).toBe(enRouteId)
		}
	})

	it('logs a POI_CREATED and one POI_ASSIGNMENT_CREATED entry per dispatched Asset', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const result = await caller.poiAssignment.placeAndDispatch({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			name: 'Destination',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			assetIds: [asset.id],
		})

		const entries = await waitFor(async () => {
			const rows = await caller.logEntry.list({ operationId: operation.id })
			const hasBoth =
				rows.some((row) => row.code === 'POI_CREATED' && row.targetId === result.poi.id) &&
				rows.some(
					(row) =>
						row.code === 'POI_ASSIGNMENT_CREATED' && row.targetId === result.assignments[0]?.id,
				)
			return hasBoth ? rows : undefined
		})
		expect(entries).toContainEqual(
			expect.objectContaining({ code: 'POI_CREATED', targetId: result.poi.id }),
		)
		expect(entries).toContainEqual(
			expect.objectContaining({
				code: 'POI_ASSIGNMENT_CREATED',
				targetId: result.assignments[0]?.id,
			}),
		)
	})

	it('rolls back the whole transaction — no POI created — when one Asset id does not exist', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const beforeCount = (await caller.poi.list({ operationId: operation.id })).length

		await expect(
			caller.poiAssignment.placeAndDispatch({
				operationId: operation.id,
				lat: 48.85,
				lon: 2.35,
				name: 'Destination',
				poiTypeId: await defaultPoiTypeId(ctx, operation.id),
				assetIds: [asset.id, crypto.randomUUID()],
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		const afterCount = (await caller.poi.list({ operationId: operation.id })).length
		expect(afterCount).toBe(beforeCount)
		// Not even hidden-but-persisted: the transaction rolled back entirely, so the
		// dispatch to the real Asset never landed either.
		const dispatches = await caller.poiAssignment.listActive({ operationId: operation.id })
		expect(dispatches.filter((d) => d.assetId === asset.id)).toHaveLength(0)
	})

	// Discipline — a resend after an unknown outcome
	// (network failure right after the transaction commits) must land on the same POI
	// and the same dispatches, never a second point.
	it('replaying with the same client-supplied POI id creates neither a second point nor a second dispatch', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)
		const input = {
			id: crypto.randomUUID(),
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			name: 'Destination',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			assetIds: [asset.id],
		}

		const first = await caller.poiAssignment.placeAndDispatch(input)
		const resent = await caller.poiAssignment.placeAndDispatch(input)

		expect(resent.poi.id).toBe(first.poi.id)
		expect(resent.assignments.map((a) => a.id)).toEqual(first.assignments.map((a) => a.id))

		const listed = await caller.poi.list({ operationId: operation.id })
		expect(listed.filter((p) => p.id === first.poi.id)).toHaveLength(1)
		const dispatches = await caller.poiAssignment.listForPoi({ poiId: first.poi.id })
		expect(dispatches).toHaveLength(1)
	})

	it('rejects a Member (no self-service door — PC-only gesture)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation, asset } = await createOperationWithAssetAs(adminCtx, org.id)

		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await expect(
			createCaller(memberCtx).poiAssignment.placeAndDispatch({
				operationId: operation.id,
				lat: 48.85,
				lon: 2.35,
				name: 'Destination',
				poiTypeId: await defaultPoiTypeId(adminCtx, operation.id),
				assetIds: [asset.id],
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('disappears from poi.list once its only dispatch ends, without deleting any row', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const result = await caller.poiAssignment.placeAndDispatch({
			operationId: operation.id,
			lat: 48.85,
			lon: 2.35,
			name: 'Destination',
			poiTypeId: await defaultPoiTypeId(ctx, operation.id),
			assetIds: [asset.id],
		})

		const whileActive = await caller.poi.list({ operationId: operation.id })
		expect(whileActive.map((p) => p.id)).toContain(result.poi.id)

		await caller.poiAssignment.unassign({ id: result.assignments[0]?.id as string })

		const afterEnded = await caller.poi.list({ operationId: operation.id })
		expect(afterEnded.map((p) => p.id)).not.toContain(result.poi.id)

		const [poiRow] = await db
			.select()
			.from(pointsOfInterest)
			.where(eq(pointsOfInterest.id, result.poi.id))
		expect(poiRow).toBeDefined()
	})
})
