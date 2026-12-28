import { describe, expect, it } from 'vitest'

import { DEFAULT_LAYER_STYLE } from './layer'
import { type LayerExportTree, buildLayerGeoJson, readLayerExportFields } from './layer-geojson'
import { toLayerProperties } from './layer-import'

// Attribute types through `buildLayerGeoJson`, and back through the import.
const none = { color: null, strokeWidth: null, fillOpacity: null }
const point = { type: 'Point' as const, coordinates: [4.95, 45.85] as [number, number] }

const withProperties = (...rows: Record<string, string>[]): LayerExportTree => ({
	layers: [{ id: 'root', parentLayerId: null, name: 'Mares', ...none }],
	features: rows.map((properties, index) => ({
		layerId: 'root',
		geometry: point,
		name: `Mare ${index}`,
		description: '',
		properties,
		...none,
	})),
	sources: [],
})

const exported = (tree: LayerExportTree) =>
	buildLayerGeoJson(tree, 'root').features.map((feature) => feature.properties)

describe('buildLayerGeoJson attribute types', () => {
	it('gives back as numbers the attributes imported as numbers', () => {
		const imported = toLayerProperties({ profondeur: 60, surface: 12.5, nom: 'Mare' })
		const [first] = exported(withProperties(imported, { profondeur: '-3', surface: '0' }))
		expect(first).toMatchObject({ profondeur: 60, surface: 12.5, nom: 'Mare' })
	})

	it('keeps as text an attribute with one value that is not a plain number', () => {
		for (const odd of ['01000', '1e5', '', '12.50', ' 60', '-0', 'Infinity', '9007199254740993']) {
			const [first] = exported(withProperties({ code: '60' }, { code: odd }))
			expect(first?.code, odd).toBe('60')
		}
	})

	it('decides per attribute, and an Objet without it does not count', () => {
		const [first, second] = exported(
			withProperties({ cp: '01000', n: '7' }, { n: '8', autre: 'x' }),
		)
		expect(first).toMatchObject({ cp: '01000', n: 7 })
		expect(second).toMatchObject({ n: 8, autre: 'x' })
	})

	it('keeps the export keys as they were', () => {
		const [first] = exported(withProperties({ n: '7' }))
		expect(first).toMatchObject({ faufil_nom: 'Mare 0', faufil_epaisseur: 2 })
	})

	it('reimports to the same attributes and style', () => {
		const original = withProperties({ profondeur: '60', cp: '01000' }, { profondeur: '12.5' })
		const reimported = buildLayerGeoJson(original, 'root').features.map((feature) =>
			readLayerExportFields(toLayerProperties(JSON.parse(JSON.stringify(feature.properties)))),
		)
		expect(reimported.map((fields) => fields.properties)).toEqual(
			original.features.map((feature) => feature.properties),
		)
		expect(reimported[0]?.style).toEqual(DEFAULT_LAYER_STYLE)
	})
})
