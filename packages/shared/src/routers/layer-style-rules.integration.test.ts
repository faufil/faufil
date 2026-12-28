import { db, operationMembers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function setup() {
	const { ctx: adminCtx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	const { operation } = await createOperationWithAssetAs(adminCtx, org.id)
	const admin = createCaller(adminCtx)

	async function memberCaller(role: 'EDITOR' | 'OBSERVER') {
		const { ctx, userId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, userId, 'EDITOR')
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role,
		})
		return createCaller(ctx)
	}

	return { operation, admin, memberCaller }
}

describe('layer.update styleRules', () => {
	it('an Éditeur sets the label rule; the tree reads it back; null goes back to inherited', async () => {
		const { operation, admin, memberCaller } = await setup()
		const editor = await memberCaller('EDITOR')
		const layer = await admin.layer.create({ operationId: operation.id, name: 'Points d’eau' })
		expect(layer.styleRules).toBeNull()

		const rules = { label: { mode: 'attribute' as const, attribute: 'nom' } }
		await editor.layer.update({ id: layer.id, styleRules: rules })
		const tree = await admin.layer.tree({ operationId: operation.id })
		expect(tree.layers.find((l) => l.id === layer.id)?.styleRules).toEqual(rules)

		const cleared = await editor.layer.update({ id: layer.id, styleRules: null })
		expect(cleared.styleRules).toBeNull()
	})

	it('an Observateur cannot change styleRules', async () => {
		const { operation, admin, memberCaller } = await setup()
		const observer = await memberCaller('OBSERVER')
		const layer = await admin.layer.create({ operationId: operation.id, name: 'Secteurs' })

		await expect(
			observer.layer.update({ id: layer.id, styleRules: { label: { mode: 'name' } } }),
		).rejects.toThrow(/FORBIDDEN/)
		const tree = await admin.layer.tree({ operationId: operation.id })
		expect(tree.layers.find((l) => l.id === layer.id)?.styleRules).toBeNull()
	})

	it('refuses a rule that does not match the schema', async () => {
		const { operation, admin } = await setup()
		const layer = await admin.layer.create({ operationId: operation.id, name: 'Secteurs' })
		await expect(
			admin.layer.update({
				id: layer.id,
				// @ts-expect-error an attribute rule needs its attribute
				styleRules: { label: { mode: 'attribute' } },
			}),
		).rejects.toThrow()
	})
})
