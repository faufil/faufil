import { db, eq, operationMembers, operations, pool } from '@faufil/db'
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
	name: 'Cadastre',
	sourceLabel: 'Etalab',
	urlTemplate: 'https://data.geopf.fr/tiles/CADASTRALPARCELS/{z}/{x}/{y}.png',
	attribution: '© Etalab, DGFiP',
	defaultOpacity: 60,
}

// Operation tier of the Calque de référence Template→copy
// pair: the Operation's own, independently-editable copy
// of its owning Organization's mapLayerTemplates. The copy itself is tested in
// operation.integration.test.ts; this file covers CRUD/gates/reorder on an
// Operation's copy directly, same shape as poi-type.integration.test.ts.
describe('mapLayer router', () => {
	it('create + list on an Operation’s own copy', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)

		const created = await caller.mapLayer.create({ operationId: operation.id, ...validLayer })
		expect(created.name).toBe('Cadastre')
		expect(created.position).toBe(0)

		const rows = await caller.mapLayer.list({ operationId: operation.id })
		expect(rows.map((r) => r.id)).toEqual([created.id])
	})

	it('create rejects a urlTemplate missing {z}/{x}/{y} (design 2e)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)

		await expect(
			createCaller(ctx).mapLayer.create({
				operationId: operation.id,
				...validLayer,
				urlTemplate: 'https://sig.val.test/geoserver/dfci/wms?service=WMS',
			}),
		).rejects.toThrow()
	})

	it('create rejects an Operation Éditeur (Admin-only, narrower than the Type catalogs on the same screen)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation } = await createOperationWithAssetAs(adminCtx, org.id)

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
			createCaller(editorCtx).mapLayer.create({ operationId: operation.id, ...validLayer }),
		).rejects.toThrow(/FORBIDDEN/)
	})

	it('update/delete reject a non-Admin, and delete removes the row', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const { operation } = await createOperationWithAssetAs(adminCtx, org.id)
		const layer = await adminCaller.mapLayer.create({ operationId: operation.id, ...validLayer })

		const { ctx: observerCtx, userId: observerUserId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: observerUserId,
			organizationId: org.id,
			role: 'OBSERVER',
		})

		await expect(
			createCaller(observerCtx).mapLayer.update({ id: layer.id, name: 'Nope' }),
		).rejects.toThrow(/FORBIDDEN/)
		await expect(createCaller(observerCtx).mapLayer.delete({ id: layer.id })).rejects.toThrow(
			/FORBIDDEN/,
		)

		const updated = await adminCaller.mapLayer.update({ id: layer.id, name: 'Cadastre 2024' })
		expect(updated.name).toBe('Cadastre 2024')

		await adminCaller.mapLayer.delete({ id: layer.id })
		expect(await adminCaller.mapLayer.list({ operationId: operation.id })).toEqual([])
	})

	it('reorder renumbers to the submitted order and rejects an incomplete list', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)

		const a = await caller.mapLayer.create({ operationId: operation.id, ...validLayer, name: 'A' })
		const b = await caller.mapLayer.create({ operationId: operation.id, ...validLayer, name: 'B' })

		const reordered = await caller.mapLayer.reorder({
			operationId: operation.id,
			orderedIds: [b.id, a.id],
		})
		expect(reordered.map((r) => r.id)).toEqual([b.id, a.id])
		expect(reordered.map((r) => r.position)).toEqual([0, 1])

		await expect(
			caller.mapLayer.reorder({ operationId: operation.id, orderedIds: [b.id] }),
		).rejects.toThrow(/Reorder rejected \(missing-id\)/)
	})

	it('list reaches an Observer with no Organization membership at all (public demo-link shape)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const { operation } = await createOperationWithAssetAs(adminCtx, org.id)
		await adminCaller.mapLayer.create({ operationId: operation.id, ...validLayer })

		const { ctx: observerCtx, userId: observerUserId } = await signUpAndAuthenticate()
		// Deliberately no addOrganizationMember call — a public-link
		// service account carries an operationMembers row and nothing else.
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId: observerUserId,
			organizationId: org.id,
			role: 'OBSERVER',
		})

		const rows = await createCaller(observerCtx).mapLayer.list({ operationId: operation.id })
		expect(rows).toHaveLength(1)
	})

	it('list rejects a caller with no membership on the Operation', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const { operation } = await createOperationWithAssetAs(adminCtx, org.id)

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).mapLayer.list({ operationId: operation.id }),
		).rejects.toThrow(/FORBIDDEN/)
	})

	it('a Template added to the Organization catalog after the Operation was created never appears on it (copied once, no live reference)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)

		expect(await caller.mapLayer.list({ operationId: operation.id })).toEqual([])
		await caller.mapLayerTemplate.create({ organizationId: org.id, ...validLayer })
		expect(await caller.mapLayer.list({ operationId: operation.id })).toEqual([])
	})

	it('an ownerless Operation simply has no copies, rather than erroring', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)
		const { operation } = await createOperationWithAssetAs(ctx, org.id)
		await caller.mapLayer.create({ operationId: operation.id, ...validLayer })

		await db
			.update(operations)
			.set({ owningOrganizationId: null })
			.where(eq(operations.id, operation.id))

		// The Operation keeps its own already-copied layer — losing the owner
		// doesn't retroactively empty it, unlike the old live-reference read.
		expect(await caller.mapLayer.list({ operationId: operation.id })).toHaveLength(1)
	})
})
