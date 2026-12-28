import { and, db, operationMembers, pool } from '@faufil/db'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

afterAll(async () => {
	await pool.end()
})

describe('meshtasticChannel router (Operation channel provisioning)', () => {
	it('generates the op channel once and returns the same one on repeat (idempotent)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const caller = createCaller(ctx)

		// Not provisioned yet.
		expect(await caller.meshtasticChannel.get({ operationId: operation.id })).toBeNull()

		const first = await caller.meshtasticChannel.getOrCreate({ operationId: operation.id })
		expect(first.channelName).toMatch(/.+/)
		expect(Buffer.from(first.positionPsk, 'base64')).toHaveLength(32)
		expect(Buffer.from(first.messagesPsk, 'base64')).toHaveLength(32)
		expect(first.positionPsk).not.toBe(first.messagesPsk)

		// Idempotent: a second provisioning (e.g. from another poste) reuses the same channel.
		const second = await caller.meshtasticChannel.getOrCreate({ operationId: operation.id })
		expect(second.id).toBe(first.id)
		expect(second.positionPsk).toBe(first.positionPsk)
		expect(second.messagesPsk).toBe(first.messagesPsk)

		// And a second poste can read it to configure its receiver.
		const fetched = await caller.meshtasticChannel.get({ operationId: operation.id })
		expect(fetched?.id).toBe(first.id)
	})

	it('gates the channel (PSK) to the Operation Admin/Éditeur, not a plain Member', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		const { userId: memberId, ctx: memberCtx } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: memberId,
			organizationId: org.id,
			role: 'MEMBER',
		})

		await expect(
			createCaller(memberCtx).meshtasticChannel.getOrCreate({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		await expect(
			createCaller(memberCtx).meshtasticChannel.get({ operationId: operation.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})
})
