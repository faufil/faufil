import { db, logEntries, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

// « En pause depuis 14:02 » on a Moyen's sheet: the start of its ongoing Pause,
// read from the Journal's `ASSET_STATUS_CHANGED` trail.

async function setUp() {
	const { ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const { operation, asset } = await createOperationWithAssetAs(ctx, org.id)
	const caller = createCaller(ctx)
	const statuses = await caller.assetStatus.list({ operationId: operation.id })
	const statusId = (code: string) => {
		const status = statuses.find((candidate) => candidate.code === code)
		if (!status) throw new Error(`${code} status not seeded`)
		return status.id
	}
	return { ctx, org, operation, asset, caller, statusId }
}

describe('assetSheet.pausedSince', () => {
	it('gives the time the Moyen went into Pause, and null once it resumes', async () => {
		const { caller, operation, asset, statusId } = await setUp()
		const input = { operationId: operation.id, assetId: asset.id }
		expect(await caller.assetSheet.pausedSince(input)).toEqual({ since: null })

		const before = Date.now()
		await caller.asset.update({ id: asset.id, statusId: statusId('unavailable') })
		const { since } = await waitFor(async () => {
			const result = await caller.assetSheet.pausedSince(input)
			return result.since ? result : undefined
		})
		expect(since?.getTime()).toBeGreaterThanOrEqual(before - 1000)

		await caller.asset.update({ id: asset.id, statusId: statusId('available') })
		await waitFor(async () => {
			const result = await caller.assetSheet.pausedSince(input)
			return result.since === null ? result : undefined
		})
	})

	it('keeps the start of the Pause, not a later entry that confirms it', async () => {
		const { ctx, operation, asset } = await setUp()
		const pausedAt = new Date(Date.now() - 60 * 60 * 1000)
		const entry = {
			operationId: operation.id,
			authorId: ctx.session?.user.id as string,
			kind: 'system' as const,
			code: 'ASSET_STATUS_CHANGED' as const,
			targetType: 'asset' as const,
			targetId: asset.id,
			content: 'Indisponible',
			visibility: 'OPERATION' as const,
			newStatusCode: 'unavailable',
		}
		await db.insert(logEntries).values([
			{ ...entry, id: crypto.randomUUID(), createdAt: pausedAt },
			{ ...entry, id: crypto.randomUUID(), createdAt: new Date(pausedAt.getTime() + 60_000) },
		])
		const { since } = await createCaller(ctx).assetSheet.pausedSince({
			operationId: operation.id,
			assetId: asset.id,
		})
		expect(since?.toISOString()).toBe(pausedAt.toISOString())
	})

	it('gives null for a Moyen created Indisponible, with no Journal entry', async () => {
		const { ctx, caller, org, operation, statusId } = await setUp()
		const asset = await caller.asset.create({
			name: 'Guet',
			assetTypeId: await defaultAssetTypeId(ctx, operation.id),
			organizationId: org.id,
			operationId: operation.id,
			statusId: statusId('unavailable'),
		})
		expect(
			await caller.assetSheet.pausedSince({ operationId: operation.id, assetId: asset.id }),
		).toEqual({ since: null })
	})

	it('is read by any member of the Operation, an Observateur too, and no one else', async () => {
		const { ctx, caller, org, operation, asset } = await setUp()
		const input = { operationId: operation.id, assetId: asset.id }
		const observer = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: observer.userId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		expect(await createCaller(observer.ctx).assetSheet.pausedSince(input)).toEqual({
			since: null,
		})

		const outsider = await signUpAndAuthenticate()
		await expect(createCaller(outsider.ctx).assetSheet.pausedSince(input)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})

		const other = await createOperationWithAssetAs(ctx, org.id)
		await expect(
			caller.assetSheet.pausedSince({ operationId: operation.id, assetId: other.asset.id }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})
})
