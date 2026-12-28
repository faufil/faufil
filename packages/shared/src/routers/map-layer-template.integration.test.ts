import { pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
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

// Organization tier of the Calque de référence Template→copy
// pair. This is the catalog Paramètres d'Organisation ›
// Calques manages; the Operation-scoped copy (`mapLayer` router) is tested
// separately in map-layer.integration.test.ts, and their Template→copy
// relationship itself in operation.integration.test.ts.
describe('mapLayerTemplate router', () => {
	it('create + list: an Admin creates a layer template, list returns it', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const created = await caller.mapLayerTemplate.create({ organizationId: org.id, ...validLayer })
		expect(created.name).toBe('Cadastre')
		expect(created.position).toBe(0)

		const rows = await caller.mapLayerTemplate.list({ organizationId: org.id })
		expect(rows.map((r) => r.id)).toEqual([created.id])
	})

	it('create rejects a urlTemplate missing {z}/{x}/{y} (design 2e)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)

		await expect(
			createCaller(ctx).mapLayerTemplate.create({
				organizationId: org.id,
				...validLayer,
				urlTemplate: 'https://sig.val.test/geoserver/dfci/wms?service=WMS',
			}),
		).rejects.toThrow()
	})

	it('create rejects an Editor of the Organization (Admin-only, narrower than the Type catalogs)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { ctx: editorCtx, userId: editorUserId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, editorUserId, 'EDITOR')

		await expect(
			createCaller(editorCtx).mapLayerTemplate.create({ organizationId: org.id, ...validLayer }),
		).rejects.toThrow(/FORBIDDEN/)
	})

	it('update/delete reject a non-Admin, and delete removes the row', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const adminCaller = createCaller(adminCtx)
		const layer = await adminCaller.mapLayerTemplate.create({ organizationId: org.id, ...validLayer })

		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, memberUserId, 'MEMBER')

		await expect(
			createCaller(memberCtx).mapLayerTemplate.update({ id: layer.id, name: 'Nope' }),
		).rejects.toThrow(/FORBIDDEN/)
		await expect(
			createCaller(memberCtx).mapLayerTemplate.delete({ id: layer.id }),
		).rejects.toThrow(/FORBIDDEN/)

		const updated = await adminCaller.mapLayerTemplate.update({
			id: layer.id,
			name: 'Cadastre 2024',
		})
		expect(updated.name).toBe('Cadastre 2024')

		await adminCaller.mapLayerTemplate.delete({ id: layer.id })
		expect(await adminCaller.mapLayerTemplate.list({ organizationId: org.id })).toEqual([])
	})

	it('reorder renumbers to the submitted order and rejects an incomplete list', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const caller = createCaller(ctx)

		const a = await caller.mapLayerTemplate.create({
			organizationId: org.id,
			...validLayer,
			name: 'A',
		})
		const b = await caller.mapLayerTemplate.create({
			organizationId: org.id,
			...validLayer,
			name: 'B',
		})

		const reordered = await caller.mapLayerTemplate.reorder({
			organizationId: org.id,
			orderedIds: [b.id, a.id],
		})
		expect(reordered.map((r) => r.id)).toEqual([b.id, a.id])
		expect(reordered.map((r) => r.position)).toEqual([0, 1])

		await expect(
			caller.mapLayerTemplate.reorder({ organizationId: org.id, orderedIds: [b.id] }),
		).rejects.toThrow(/Reorder rejected \(missing-id\)/)
	})
})
