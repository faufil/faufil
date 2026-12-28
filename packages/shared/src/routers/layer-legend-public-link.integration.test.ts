import { db, operationMembers, operationPublicLinks, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

function classes(value: string) {
	return {
		color: {
			mode: 'classes' as const,
			attribute: 'type',
			classes: [{ value, color: '#0f766e' }],
			other: '#555555',
		},
	}
}

// A Calque's legend is read from its style: the public link
// gets the style of a Calque shown by default, and nothing of one hidden by
// default, nor of what it holds.
describe('layer legends on the public link', () => {
	it('sends the style rules of a shown Calque only', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const admin = createCaller(adminCtx)
		const { operation } = await createOperationWithAssetAs(adminCtx, org.id)
		const { userId: visitorId, ctx: visitorCtx } = await signUpAndAuthenticate()
		await db.insert(operationPublicLinks).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			label: 'Mairie',
			secretHash: crypto.randomUUID(),
			serviceUserId: visitorId,
			operationType: 'TRAINING',
		})
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: visitorId,
			organizationId: org.id,
			role: 'OBSERVER',
		})

		const shown = await admin.layer.create({ operationId: operation.id, name: 'Points' })
		const hidden = await admin.layer.create({
			operationId: operation.id,
			name: 'Brouillon',
			defaultVisible: false,
		})
		const underHidden = await admin.layer.create({
			operationId: operation.id,
			parentLayerId: hidden.id,
			name: 'Sous-calque',
		})
		await admin.layer.update({ id: shown.id, styleRules: classes('Citerne') })
		await admin.layer.update({ id: hidden.id, styleRules: classes('Classe-du-brouillon') })
		await admin.layer.update({ id: underHidden.id, styleRules: classes('Classe-du-sous-calque') })

		const tree = await createCaller(visitorCtx).layer.tree({ operationId: operation.id })
		expect(tree.layers.map((layer) => layer.styleRules)).toEqual([classes('Citerne')])
		const wire = JSON.stringify(tree)
		expect(wire).not.toContain('Classe-du-brouillon')
		expect(wire).not.toContain('Classe-du-sous-calque')
	})
})
