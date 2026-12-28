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

const validLayer = {
	name: 'Densité de population',
	sourceLabel: 'NASA',
	urlTemplate: 'https://gibs.test/{z}/{y}/{x}.png',
	attribution: 'NASA SEDAC / CIESIN',
	defaultOpacity: 80,
}

// The legend address follows the tile address rule: Admin only.
describe('mapLayer legend', () => {
	it('an Éditeur cannot change the legend address, an Admin can set and clear it', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const { operation } = await createOperationWithAssetAs(adminCtx, org.id)
		const layer = await adminCaller.mapLayer.create({
			operationId: operation.id,
			...validLayer,
			legendUrl: 'https://gibs.test/legend.png',
		})
		expect(layer.legendUrl).toBe('https://gibs.test/legend.png')

		const { ctx: editorCtx, userId: editorUserId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, editorUserId, 'EDITOR')
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: editorUserId,
			organizationId: org.id,
			role: 'EDITOR',
		})
		await expect(
			createCaller(editorCtx).mapLayer.update({
				id: layer.id,
				legendUrl: 'https://evil.test/legend.png',
			}),
		).rejects.toThrow(/FORBIDDEN/)

		const changed = await adminCaller.mapLayer.update({
			id: layer.id,
			legendUrl: 'https://gibs.test/legend-v2.png',
		})
		expect(changed.legendUrl).toBe('https://gibs.test/legend-v2.png')

		// The tree the Calques tab reads carries it too.
		const tree = await adminCaller.layer.tree({ operationId: operation.id })
		expect(tree.sources.find((s) => s.id === layer.id)?.legendUrl).toBe(
			'https://gibs.test/legend-v2.png',
		)

		const cleared = await adminCaller.mapLayer.update({ id: layer.id, legendUrl: '' })
		expect(cleared.legendUrl).toBeNull()
	})

	it('create rejects a non-https legend address', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		await expect(
			createCaller(ctx).mapLayer.create({
				operationId: operation.id,
				...validLayer,
				legendUrl: 'http://gibs.test/legend.png',
			}),
		).rejects.toThrow()
	})
})
