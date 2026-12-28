import { and, authMembers, db, pool } from '@faufil/db'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { afterAll, describe, expect, it } from 'vitest'

afterAll(async () => {
	await pool.end()
})

describe('assetStatusTemplate router (Organization status editor)', () => {
	it('list returns the 5 seeded statuses in lifecycle order', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		const rows = await createCaller(ctx).assetStatusTemplate.list({ organizationId: org.id })
		expect(rows.map((r) => r.code)).toEqual([
			'available',
			'en_route',
			'active',
			'unavailable',
			'out_of_service',
		])
	})

	it('update changes label + colour only; code and isReserved stay immutable', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const [available] = await caller.assetStatusTemplate.list({ organizationId: org.id })
		if (!available) throw new Error('no seeded status')

		const updated = await caller.assetStatusTemplate.update({
			id: available.id,
			label: 'En rando',
			color: '#123456',
		})
		expect(updated.label).toBe('En rando')
		expect(updated.color).toBe('#123456')
		expect(updated.code).toBe(available.code)
		expect(updated.isReserved).toBe(available.isReserved)
	})

	it('update with an empty label resets it to null (translatable default)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const [status] = await caller.assetStatusTemplate.list({ organizationId: org.id })
		if (!status) throw new Error('no seeded status')

		await caller.assetStatusTemplate.update({ id: status.id, label: 'Custom', color: status.color })
		const reset = await caller.assetStatusTemplate.update({
			id: status.id,
			label: '',
			color: status.color,
		})
		expect(reset.label).toBeNull()
	})

	it('update rejects a non-Editor of the Organization (FORBIDDEN)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const [status] = await createCaller(adminCtx).assetStatusTemplate.list({
			organizationId: org.id,
		})
		if (!status) throw new Error('no seeded status')

		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: org.betterAuthOrganizationId,
			userId: memberUserId,
			role: 'member',
			organizationRole: 'MEMBER',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})

		await expect(
			createCaller(memberCtx).assetStatusTemplate.update({
				id: status.id,
				label: 'Nope',
				color: '#000000',
			}),
		).rejects.toThrow(/FORBIDDEN/)
	})
})
