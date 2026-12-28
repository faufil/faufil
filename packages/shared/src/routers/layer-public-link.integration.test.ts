import { db, layerLinks, operationMembers, operationPublicLinks, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { isLayerItemHiddenFromUser } from '../public-link-layer-scope'
import {
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const tiles = {
	sourceLabel: 'IGN',
	urlTemplate: 'https://tiles.test/{z}/{x}/{y}.png',
	attribution: 'IGN',
	defaultOpacity: 80,
}
const point = { type: 'Point' as const, coordinates: [4.9, 45.8] as [number, number] }

async function setUp() {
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

	const shown = await admin.layer.create({ operationId: operation.id, name: 'Secteurs' })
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
	const shownFeature = await admin.layer.createFeature({ layerId: shown.id, geometry: point })
	const hiddenFeature = await admin.layer.createFeature({
		layerId: underHidden.id,
		geometry: point,
	})
	const shownSource = await admin.mapLayer.create({
		operationId: operation.id,
		name: 'Plan',
		...tiles,
	})
	const sourceUnderHidden = await admin.mapLayer.create({
		operationId: operation.id,
		layerId: hidden.id,
		name: 'Cadastre',
		...tiles,
	})
	const hiddenSource = await admin.mapLayer.create({
		operationId: operation.id,
		name: 'Ortho',
		...tiles,
	})
	await admin.layer.updateSource({ id: hiddenSource.id, defaultVisible: false })

	return {
		admin,
		visitor: createCaller(visitorCtx),
		visitorId,
		adminId: adminCtx.session?.user.id as string,
		operation,
		shown,
		hidden,
		underHidden,
		shownFeature,
		hiddenFeature,
		shownSource,
		sourceUnderHidden,
		hiddenSource,
	}
}

// The public link sees the default view and is never sent
// what is hidden by default.
describe('layer tree on the public link', () => {
	it('layer.tree leaves out Calques, Objets and Sources hidden by default', async () => {
		const f = await setUp()

		const tree = await f.visitor.layer.tree({ operationId: f.operation.id })
		expect(tree.layers.map((l) => l.id)).toEqual([f.shown.id])
		expect(tree.features.map((o) => o.id)).toEqual([f.shownFeature.id])
		expect(tree.sources.map((s) => s.id)).toEqual([f.shownSource.id])
		const wire = JSON.stringify(tree)
		for (const name of ['Brouillon', 'Sous-calque', 'Cadastre', 'Ortho']) {
			expect(wire).not.toContain(name)
		}

		// A member still reads the whole tree.
		const full = await f.admin.layer.tree({ operationId: f.operation.id })
		expect(full.layers).toHaveLength(3)
		expect(full.features).toHaveLength(2)
		expect(full.sources).toHaveLength(3)
	})

	it('mapLayer.list and layerLink.list follow the same default view', async () => {
		const f = await setUp()
		await db.insert(layerLinks).values([
			{
				operationId: f.operation.id,
				layerId: f.shown.id,
				sourceKind: 'file',
				sourceFormat: 'geojson',
				status: 'ready',
			},
			{
				operationId: f.operation.id,
				layerId: f.underHidden.id,
				sourceKind: 'file',
				sourceFormat: 'geojson',
				status: 'ready',
			},
		])

		const sources = await f.visitor.mapLayer.list({ operationId: f.operation.id })
		expect(sources.map((s) => s.id)).toEqual([f.shownSource.id])
		const links = await f.visitor.layerLink.list({ operationId: f.operation.id })
		expect(links.map((l) => l.layerId)).toEqual([f.shown.id])

		expect(await f.admin.mapLayer.list({ operationId: f.operation.id })).toHaveLength(3)
		expect(await f.admin.layerLink.list({ operationId: f.operation.id })).toHaveLength(2)
	})

	it('the file routes refuse a hidden Calque or Source to the public link only', async () => {
		const f = await setUp()
		const op = f.operation.id

		expect(await isLayerItemHiddenFromUser(f.visitorId, op, { layerId: f.shown.id })).toBe(false)
		expect(await isLayerItemHiddenFromUser(f.visitorId, op, { layerId: f.underHidden.id })).toBe(
			true,
		)
		expect(await isLayerItemHiddenFromUser(f.visitorId, op, { sourceId: f.hiddenSource.id })).toBe(
			true,
		)
		expect(await isLayerItemHiddenFromUser(f.adminId, op, { layerId: f.underHidden.id })).toBe(
			false,
		)
	})

	it('the Journal does not name a Calque hidden by default to the public link', async () => {
		const f = await setUp()
		const op = f.operation.id
		await f.admin.layer.delete({ id: f.underHidden.id })
		const hasDeletion = (entries: { content: string }[]) =>
			entries.some((e) => e.content.includes('supprimé')) ? entries : undefined
		const full = await waitFor(async () =>
			hasDeletion(await f.admin.logEntry.list({ operationId: op })),
		)
		expect(JSON.stringify(full)).toContain('Brouillon')

		const wire = JSON.stringify(await f.visitor.logEntry.list({ operationId: op }))
		expect(wire).toContain('Calque « Secteurs » créé.')
		for (const name of ['Brouillon', 'Sous-calque']) {
			expect(wire).not.toContain(name)
		}
	})

	it('the live Journal skips a Calque hidden by default for the public link', async () => {
		const f = await setUp()
		// setUp's own entries are written without being awaited: let them land first.
		await waitFor(async () => {
			const entries = await f.admin.logEntry.list({ operationId: f.operation.id })
			return entries.some((e) => e.content.includes('Sous-calque')) || undefined
		})
		const subscription = await f.visitor.logEntry.subscribe({ operationId: f.operation.id })
		const iterator = subscription[Symbol.asyncIterator]()
		const next = iterator.next()

		await f.admin.layer.create({
			operationId: f.operation.id,
			name: 'Secret',
			defaultVisible: false,
		})
		await new Promise((resolve) => setTimeout(resolve, 200))
		await f.admin.layer.create({ operationId: f.operation.id, name: 'Accès' })

		const { value } = await next
		await iterator.return?.()
		expect(value).toMatchObject({ content: 'Calque « Accès » créé.' })
	})
})
