import {
	and,
	db,
	eq,
	layerFeatures,
	layerLinks,
	layers,
	logEntries,
	mapLayers,
	operationMembers,
	pointsOfInterest,
	pool,
	zones,
} from '@faufil/db'
import type { LayerFeatureGeometry } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOperationWithAssetAs,
	createOrganizationAs,
	defaultPoiTypeId,
	defaultZoneTypeId,
	nextEventOfType,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const point: LayerFeatureGeometry = { type: 'Point', coordinates: [2.35, 48.85] }
const line: LayerFeatureGeometry = {
	type: 'LineString',
	coordinates: [
		[2.35, 48.85],
		[2.36, 48.86],
	],
}
const square: LayerFeatureGeometry = {
	type: 'Polygon',
	coordinates: [
		[
			[2.35, 48.85],
			[2.36, 48.85],
			[2.36, 48.86],
			[2.35, 48.86],
			[2.35, 48.85],
		],
	],
}

const tiles = {
	name: 'Cadastre',
	sourceLabel: 'Etalab',
	urlTemplate: 'https://data.geopf.fr/tiles/CADASTRALPARCELS/{z}/{x}/{y}.png',
	attribution: '© Etalab',
	defaultOpacity: 60,
}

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

	return { adminCtx, org, operation, admin, memberCaller }
}

describe('layer router', () => {
	it('lists the whole tree in one call; existing map layers show at the root as tiles', async () => {
		const { operation, admin } = await setup()
		const legacy = await admin.mapLayer.create({ operationId: operation.id, ...tiles })
		const folder = await admin.layer.create({ operationId: operation.id, name: 'DFCI' })
		const child = await admin.layer.create({
			operationId: operation.id,
			parentLayerId: folder.id,
			name: 'Pistes',
		})
		const feature = await admin.layer.createFeature({ layerId: child.id, geometry: line })

		const tree = await admin.layer.tree({ operationId: operation.id })
		expect(tree.layers.map((l) => l.id)).toEqual([folder.id, child.id])
		expect(tree.layers.find((l) => l.id === child.id)?.parentLayerId).toBe(folder.id)
		expect(tree.features.map((f) => f.id)).toEqual([feature.id])
		const source = tree.sources.find((s) => s.id === legacy.id)
		expect(source).toMatchObject({ layerId: null, kind: 'tiles', defaultVisible: true })
		// The legacy control still reads its list unchanged.
		expect((await admin.mapLayer.list({ operationId: operation.id })).map((l) => l.id)).toEqual([
			legacy.id,
		])
	})

	it('refuses to move a layer into itself or one of its descendants', async () => {
		const { operation, admin } = await setup()
		const a = await admin.layer.create({ operationId: operation.id, name: 'A' })
		const b = await admin.layer.create({
			operationId: operation.id,
			parentLayerId: a.id,
			name: 'B',
		})
		const c = await admin.layer.create({
			operationId: operation.id,
			parentLayerId: b.id,
			name: 'C',
		})

		await expect(
			admin.layer.move({ kind: 'layer', id: a.id, parentLayerId: c.id }),
		).rejects.toThrow(/itself or one of its descendants/)
		await expect(
			admin.layer.move({ kind: 'layer', id: a.id, parentLayerId: a.id }),
		).rejects.toThrow(/BAD_REQUEST|itself/)

		// Moving a leaf to the root, then to a sibling's rank, works.
		await admin.layer.move({ kind: 'layer', id: c.id, parentLayerId: null, index: 0 })
		const tree = await admin.layer.tree({ operationId: operation.id })
		const rootIds = tree.layers.filter((l) => l.parentLayerId === null).map((l) => l.id)
		expect(rootIds).toEqual([c.id, a.id])
	})

	it('moves a feature and a source between layers, ranks included', async () => {
		const { operation, admin } = await setup()
		const a = await admin.layer.create({ operationId: operation.id, name: 'A' })
		const b = await admin.layer.create({ operationId: operation.id, name: 'B' })
		const f1 = await admin.layer.createFeature({ layerId: a.id, geometry: point })
		const f2 = await admin.layer.createFeature({ layerId: b.id, geometry: point })
		const src = await admin.mapLayer.create({ operationId: operation.id, ...tiles })

		await admin.layer.move({ kind: 'feature', id: f1.id, parentLayerId: b.id, index: 0 })
		await expect(
			admin.layer.move({ kind: 'feature', id: f1.id, parentLayerId: null }),
		).rejects.toThrow(/BAD_REQUEST|must live in a layer/)
		await admin.layer.move({ kind: 'source', id: src.id, parentLayerId: a.id })

		const tree = await admin.layer.tree({ operationId: operation.id })
		expect(tree.features.filter((f) => f.layerId === b.id).map((f) => f.id)).toEqual([f1.id, f2.id])
		expect(tree.sources.find((s) => s.id === src.id)?.layerId).toBe(a.id)
	})

	it('deleting a layer removes its sub-layers, objects and sources and returns the exact count', async () => {
		const { operation, admin } = await setup()
		const root = await admin.layer.create({ operationId: operation.id, name: 'Racine' })
		const sub = await admin.layer.create({
			operationId: operation.id,
			parentLayerId: root.id,
			name: 'Sous',
		})
		const other = await admin.layer.create({ operationId: operation.id, name: 'Autre' })
		await admin.layer.createFeature({ layerId: root.id, geometry: point })
		await admin.layer.createFeature({ layerId: sub.id, geometry: line })
		await admin.layer.createFeature({ layerId: sub.id, geometry: square })
		const otherFeature = await admin.layer.createFeature({ layerId: other.id, geometry: point })
		const src = await admin.mapLayer.create({
			operationId: operation.id,
			layerId: sub.id,
			...tiles,
		})

		const count = await admin.layer.delete({ id: root.id })
		expect(count).toEqual({ layers: 1, features: 3, sources: 1 })

		const tree = await admin.layer.tree({ operationId: operation.id })
		expect(tree.layers.map((l) => l.id)).toEqual([other.id])
		expect(tree.features.map((f) => f.id)).toEqual([otherFeature.id])
		expect(tree.sources.find((s) => s.id === src.id)).toBeUndefined()
		const leftover = await db.select().from(mapLayers).where(eq(mapLayers.id, src.id))
		expect(leftover).toHaveLength(0)
	})

	it('converts a point to a POI and a polygon to a Zone, removing the object; refuses a line', async () => {
		const { operation, admin, adminCtx } = await setup()
		const layer = await admin.layer.create({ operationId: operation.id, name: 'Croquis' })
		const poiTypeId = await defaultPoiTypeId(adminCtx, operation.id)
		const zoneTypeId = await defaultZoneTypeId(adminCtx, operation.id)

		const pt = await admin.layer.createFeature({
			layerId: layer.id,
			geometry: point,
			name: 'Citerne',
			description: 'Près du pont',
			properties: { volume: '30 m3' },
		})
		const poly = await admin.layer.createFeature({
			layerId: layer.id,
			geometry: square,
			name: 'Secteur nord',
		})
		const ln = await admin.layer.createFeature({ layerId: layer.id, geometry: line })

		await expect(admin.layer.convertFeature({ id: ln.id, poiTypeId })).rejects.toThrow(
			/BAD_REQUEST|line/,
		)
		// The Type has to match the geometry.
		await expect(admin.layer.convertFeature({ id: pt.id, zoneTypeId })).rejects.toThrow(
			/POI Type is required/,
		)

		const poiResult = await admin.layer.convertFeature({ id: pt.id, poiTypeId })
		expect(poiResult.kind).toBe('poi')
		const [poi] = await db
			.select()
			.from(pointsOfInterest)
			.where(eq(pointsOfInterest.id, poiResult.id))
		expect(poi).toMatchObject({ name: 'Citerne', poiTypeId, lat: 48.85, lon: 2.35 })

		const zoneResult = await admin.layer.convertFeature({ id: poly.id, zoneTypeId })
		expect(zoneResult.kind).toBe('zone')
		const [zone] = await db.select().from(zones).where(eq(zones.id, zoneResult.id))
		expect(zone).toMatchObject({ name: 'Secteur nord', zoneTypeId })
		expect(zone?.geometry).toEqual(square)

		const remaining = await db
			.select({ id: layerFeatures.id })
			.from(layerFeatures)
			.where(eq(layerFeatures.layerId, layer.id))
		expect(remaining.map((r) => r.id)).toEqual([ln.id])

		// The attributes survive in the Journal entry of the conversion.
		const entry = await waitFor(async () => {
			const rows = await db
				.select()
				.from(logEntries)
				.where(
					and(
						eq(logEntries.operationId, operation.id),
						eq(logEntries.code, 'LAYER_FEATURE_CONVERTED'),
						eq(logEntries.targetId, poiResult.id),
					),
				)
			return rows[0]
		})
		expect(entry.content).toContain('volume : 30 m3')
		expect(entry.content).toContain('Près du pont')
	})

	it('rights: Éditeur writes everything except a tiles source, Observateur reads only', async () => {
		const { operation, admin, memberCaller } = await setup()
		const editor = await memberCaller('EDITOR')
		const observer = await memberCaller('OBSERVER')

		const layer = await editor.layer.create({ operationId: operation.id, name: 'Éditeur' })
		const feature = await editor.layer.createFeature({ layerId: layer.id, geometry: point })
		await editor.layer.updateFeature({ id: feature.id, name: 'x' })
		await editor.layer.update({ id: layer.id, defaultVisible: false })
		await editor.layer.move({ kind: 'layer', id: layer.id, parentLayerId: null })
		await expect(editor.mapLayer.create({ operationId: operation.id, ...tiles })).rejects.toThrow(
			/FORBIDDEN/,
		)
		const src = await admin.mapLayer.create({ operationId: operation.id, ...tiles })
		await editor.layer.updateSource({ id: src.id, defaultVisible: false })
		await editor.layer.move({ kind: 'source', id: src.id, parentLayerId: layer.id })

		const tree = await observer.layer.tree({ operationId: operation.id })
		expect(tree.layers.map((l) => l.id)).toContain(layer.id)
		for (const attempt of [
			() => observer.layer.create({ operationId: operation.id, name: 'Non' }),
			() => observer.layer.update({ id: layer.id, name: 'Non' }),
			() => observer.layer.delete({ id: layer.id }),
			() => observer.layer.createFeature({ layerId: layer.id, geometry: point }),
			() => observer.layer.deleteFeature({ id: feature.id }),
			() => observer.layer.move({ kind: 'layer', id: layer.id, parentLayerId: null }),
		]) {
			await expect(attempt()).rejects.toThrow(/FORBIDDEN/)
		}

		// A stranger to the Operation reads nothing.
		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).layer.tree({ operationId: operation.id }),
		).rejects.toThrow(/FORBIDDEN/)
	})

	it('rights: the public-link service account reads the tree and writes nothing', async () => {
		const { operation, org, admin } = await setup()
		const layer = await admin.layer.create({ operationId: operation.id, name: 'Lien public' })
		const feature = await admin.layer.createFeature({ layerId: layer.id, geometry: point })

		// A public-link service account carries an OBSERVER operationMembers row
		// and no Organization membership at all.
		const { ctx, userId } = await signUpAndAuthenticate()
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: operation.id,
			userId,
			organizationId: org.id,
			role: 'OBSERVER',
		})
		const link = createCaller(ctx)

		const tree = await link.layer.tree({ operationId: operation.id })
		expect(tree.layers.map((l) => l.id)).toEqual([layer.id])
		expect(tree.features.map((f) => f.id)).toEqual([feature.id])
		for (const attempt of [
			() => link.layer.create({ operationId: operation.id, name: 'Non' }),
			() => link.layer.update({ id: layer.id, name: 'Non' }),
			() => link.layer.delete({ id: layer.id }),
			() => link.layer.createFeature({ layerId: layer.id, geometry: point }),
			() => link.layer.updateFeature({ id: feature.id, name: 'Non' }),
			() => link.layer.deleteFeature({ id: feature.id }),
			() => link.layer.move({ kind: 'layer', id: layer.id, parentLayerId: null }),
		]) {
			await expect(attempt()).rejects.toThrow(/FORBIDDEN/)
		}
	})

	it('journals creation, deletion with its count, and move of a layer', async () => {
		const { operation, admin } = await setup()
		const a = await admin.layer.create({ operationId: operation.id, name: 'Journal A' })
		const b = await admin.layer.create({ operationId: operation.id, name: 'Journal B' })
		await admin.layer.createFeature({ layerId: a.id, geometry: point })
		await admin.layer.move({ kind: 'layer', id: a.id, parentLayerId: b.id })
		await admin.layer.delete({ id: b.id })

		const codes = await waitFor(async () => {
			const rows = await db
				.select()
				.from(logEntries)
				.where(eq(logEntries.operationId, operation.id))
			const layerRows = rows.filter((r) => r.code?.startsWith('LAYER_'))
			return layerRows.length >= 4 ? layerRows : undefined
		})
		const byCode = (code: string) => codes.filter((r) => r.code === code)
		expect(byCode('LAYER_CREATED')).toHaveLength(2)
		expect(byCode('LAYER_MOVED')).toHaveLength(1)
		const deleted = byCode('LAYER_DELETED')
		expect(deleted).toHaveLength(1)
		expect(deleted[0]?.content).toContain('1 sous-calque(s), 1 objet(s), 0 source(s)')
	})

	it('broadcasts layer.changed to the Operation on any tree change', async () => {
		const { operation, admin, adminCtx } = await setup()
		const subscription = await createCaller(adminCtx).realtime.subscribe({
			operationId: operation.id,
		})
		const iterator = subscription[Symbol.asyncIterator]()
		const next = nextEventOfType(iterator, 'layer.changed')
		await admin.layer.create({ operationId: operation.id, name: 'Live' })
		expect((await next).operationId).toBe(operation.id)
		await iterator.return?.()
	})

	it('writes no Objet into a linked layer, neither drawn nor moved in', async () => {
		const { operation, admin } = await setup()
		const linked = await admin.layer.create({ operationId: operation.id, name: 'Cadastre' })
		await db.insert(layerLinks).values({
			layerId: linked.id,
			operationId: operation.id,
			sourceKind: 'url',
			sourceFormat: 'geojson',
			sourceUrl: 'https://example.org/a.geojson',
			sourceOptions: {},
			originalName: '',
			featureCount: 3000,
			perimeterOnly: false,
			status: 'ready',
		})
		const plain = await admin.layer.create({ operationId: operation.id, name: 'A' })
		const feature = await admin.layer.createFeature({ layerId: plain.id, geometry: point })

		await expect(
			admin.layer.createFeature({ layerId: linked.id, geometry: point }),
		).rejects.toThrow('read-only')
		await expect(
			admin.layer.move({ kind: 'feature', id: feature.id, parentLayerId: linked.id }),
		).rejects.toThrow('read-only')
		const rows = await db.select().from(layerFeatures).where(eq(layerFeatures.layerId, linked.id))
		expect(rows).toHaveLength(0)
	})

	it('validates geometries: open ring, one-vertex line, out-of-range coordinates', async () => {
		const { operation, admin } = await setup()
		const layer = await admin.layer.create({ operationId: operation.id, name: 'Géom' })
		const bad: unknown[] = [
			{
				type: 'Polygon',
				coordinates: [
					[
						[0, 0],
						[1, 0],
						[1, 1],
						[0, 1],
					],
				],
			},
			{ type: 'LineString', coordinates: [[0, 0]] },
			{ type: 'Point', coordinates: [181, 0] },
		]
		for (const geometry of bad) {
			await expect(
				admin.layer.createFeature({
					layerId: layer.id,
					geometry: geometry as LayerFeatureGeometry,
				}),
			).rejects.toThrow()
		}
		const rows = await db.select().from(layerFeatures).where(eq(layerFeatures.layerId, layer.id))
		expect(rows).toHaveLength(0)
		// Sanity: layers table untouched by failures.
		expect(await db.select().from(layers).where(eq(layers.id, layer.id))).toHaveLength(1)
	})
})
