import { assetPositionHistory, assignments, db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { loadReplayTrack } from './replay-track'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

describe('replay.track (historique complet chargé une fois)', () => {
	const MINUTE = 60 * 1000

	function historyRow(
		operationId: string,
		assetId: string,
		capturedAt: number,
		lat: number,
		lon: number,
	) {
		return {
			id: crypto.randomUUID(),
			assetId,
			operationId,
			lat,
			lon,
			capturedAt: new Date(capturedAt),
			// All processed at the same instant (a network catch-up): the track follows
			// capturedAt, not computedAt.
			computedAt: new Date(),
		}
	}

	it('returns every sample in [since, until], ascending by capturedAt, dropping only consecutive duplicates', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const base = Date.now() - 60 * MINUTE

		// Inserted out of order on purpose.
		await db
			.insert(assetPositionHistory)
			.values([
				historyRow(operation.id, asset.id, base + 3 * MINUTE, 48.2, 2.2),
				historyRow(operation.id, asset.id, base + 1 * MINUTE, 48.1, 2.1),
				historyRow(operation.id, asset.id, base + 2 * MINUTE, 48.1, 2.1),
				historyRow(operation.id, asset.id, base + 4 * MINUTE, 48.1, 2.1),
				historyRow(operation.id, asset.id, base - 5 * MINUTE, 47.0, 1.0),
				historyRow(operation.id, asset.id, base + 30 * MINUTE, 49.0, 3.0),
			])

		// A real client sends ISO strings (no transformer): cross that boundary.
		const track = await createCaller(ctx).replay.track({
			operationId: operation.id,
			since: new Date(base).toISOString() as unknown as Date,
			until: new Date(base + 10 * MINUTE).toISOString() as unknown as Date,
		})

		expect(track.truncated).toBe(false)
		expect(track.tracks).toEqual([
			{
				assetId: asset.id,
				t: [base + 1 * MINUTE, base + 3 * MINUTE, base + 4 * MINUTE],
				lat: [48.1, 48.2, 48.1],
				lon: [2.1, 2.2, 2.1],
				heading: [null, null, null],
			},
		])
	})

	it('keeps the oldest rows and says truncated when the row cap is reached', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const base = Date.now() - 60 * MINUTE
		await db
			.insert(assetPositionHistory)
			.values([
				historyRow(operation.id, asset.id, base + 3 * MINUTE, 48.3, 2.3),
				historyRow(operation.id, asset.id, base + 1 * MINUTE, 48.1, 2.1),
				historyRow(operation.id, asset.id, base + 2 * MINUTE, 48.2, 2.2),
			])

		const result = await loadReplayTrack({
			operationId: operation.id,
			since: new Date(base),
			until: new Date(base + 10 * MINUTE),
			rowCap: 2,
		})
		expect(result.truncated).toBe(true)
		expect(result.tracks[0]?.t).toEqual([base + 1 * MINUTE, base + 2 * MINUTE])
	})

	it('returns every Assignment of the Operation, closed ones included', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
		const { userId: crewUserId } = await signUpAndAuthenticate()
		const startedAt = new Date(Date.now() - 50 * MINUTE)
		const endedAt = new Date(Date.now() - 20 * MINUTE)
		await db.insert(assignments).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: crewUserId,
			assetId: asset.id,
			startedAt,
			endedAt,
		})

		const track = await createCaller(ctx).replay.track({
			operationId: operation.id,
			since: new Date(0),
			until: new Date(),
		})
		expect(track.assignments).toContainEqual(
			expect.objectContaining({
				assetId: asset.id,
				userId: crewUserId,
				startedAt: startedAt.getTime(),
				endedAt: endedAt.getTime(),
			}),
		)
	})

	it('is allowed for a Membre, FORBIDDEN for an Observateur', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const input = { operationId: operation.id, since: new Date(0), until: new Date() }

		const { userId: memberUserId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberUserId,
			organizationId: org.id,
			role: 'MEMBER',
		})
		await expect(createCaller(memberCtx).replay.track(input)).resolves.toMatchObject({
			tracks: expect.any(Array),
		})

		const { userId: observerUserId, ctx: observerCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: observerUserId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		await expect(createCaller(observerCtx).replay.track(input)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})
})
