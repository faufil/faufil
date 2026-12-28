import {
	and,
	assetPositionHistory,
	assignments,
	db,
	operationMembers,
	pool,
	positions,
} from '@faufil/db'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

import type { User } from 'better-auth'

afterAll(async () => {
	await pool.end()
})

describe('replay router (remontée dans le temps)', () => {
	const HOUR = 60 * 60 * 1000

	it('stateAt returns each Moyen at its last-known position ≤ T (step function), never a later one', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const now = Date.now()
		await db.insert(assetPositionHistory).values([
			{
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: 48.0,
				lon: 2.0,
				capturedAt: new Date(now - 5 * HOUR),
				computedAt: new Date(now - 5 * HOUR),
			},
			{
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: 48.3,
				lon: 2.3,
				capturedAt: new Date(now - 3 * HOUR),
				computedAt: new Date(now - 3 * HOUR), // the last one ≤ T (T = now-2h)
			},
			{
				id: crypto.randomUUID(),
				assetId: asset.id,
				operationId: operation.id,
				lat: 48.9,
				lon: 2.9,
				capturedAt: new Date(now - 1 * HOUR),
				computedAt: new Date(now - 1 * HOUR), // after T — must not be chosen
			},
		])

		const state = await caller.replay.stateAt({
			operationId: operation.id,
			at: new Date(now - 2 * HOUR),
		})
		expect(state.positions).toHaveLength(1)
		expect(state.positions[0]).toMatchObject({ assetId: asset.id, lat: 48.3, lon: 2.3 })
	})

	it('stateAt hides a Moyen with no sample ≤ T (not yet tracked at that instant)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		const now = Date.now()
		// Only sample is AFTER T — the Moyen wasn't being tracked yet at T.
		await db.insert(assetPositionHistory).values({
			id: crypto.randomUUID(),
			assetId: asset.id,
			operationId: operation.id,
			lat: 48.5,
			lon: 2.5,
			capturedAt: new Date(now - 1 * HOUR),
			computedAt: new Date(now - 1 * HOUR),
		})

		const state = await caller.replay.stateAt({
			operationId: operation.id,
			at: new Date(now - 2 * HOUR),
		})
		expect(state.positions).toHaveLength(0)
	})

	it('stateAt returns the crew (User↔Asset) active at T, excluding assignments started after / ended before T', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId: crewUserId } = await signUpAndAuthenticate()
		const { userId: pastCrewUserId } = await signUpAndAuthenticate()
		const caller = createCaller(ctx)

		const now = Date.now()
		// Active at T (started before, still open).
		await db.insert(assignments).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: crewUserId,
			assetId: asset.id,
			startedAt: new Date(now - 4 * HOUR),
			endedAt: null,
		})
		// Ended before T — must not appear.
		await db.insert(assignments).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: pastCrewUserId,
			assetId: asset.id,
			startedAt: new Date(now - 6 * HOUR),
			endedAt: new Date(now - 5 * HOUR),
		})

		const state = await caller.replay.stateAt({
			operationId: operation.id,
			at: new Date(now - 2 * HOUR),
		})
		expect(state.crew).toHaveLength(1)
		expect(state.crew[0]).toMatchObject({ assetId: asset.id, userId: crewUserId })
	})

	it('stateAt is allowed for a Membre but FORBIDDEN for an Observateur and a non-member', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)

		const at = new Date()

		// Membre — allowed.
		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await expect(
			createCaller(memberCtx).replay.stateAt({ operationId: operation.id, at }),
		).resolves.toMatchObject({ positions: expect.any(Array), crew: expect.any(Array) })

		// Observateur — deliberately excluded even though it can read the live map.
		const { userId: observerUserId, ctx: observerCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: observerUserId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		await expect(
			createCaller(observerCtx).replay.stateAt({ operationId: operation.id, at }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		// No membership at all — FORBIDDEN.
		const { ctx: outsiderCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(outsiderCtx).replay.stateAt({ operationId: operation.id, at }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
