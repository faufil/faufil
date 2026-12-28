import { describe, expect, it } from 'vitest'

import { isLayerExportKey, layerExportValue } from './layer-export-keys'
import { type LayerExportTree, buildLayerGeoJson, readLayerExportFields } from './layer-geojson'
import { toLayerProperties } from './layer-import'

const point = { type: 'Point' as const, coordinates: [4.95, 45.85] as [number, number] }
const none = { color: null, strokeWidth: null, fillOpacity: null }
const tree: LayerExportTree = {
	layers: [
		{ id: 'root', parentLayerId: null, name: 'Comptage', ...none, color: '#6d28d9' },
		{ id: 'sub', parentLayerId: 'root', name: 'Secteurs', ...none, strokeWidth: 4 },
	],
	features: [
		{ layerId: 'sub', geometry: point, name: 'Mare', description: 'Nord', properties: {}, ...none },
	],
	sources: [],
}

// The properties of an export as a file written before the rename carries them.
function withLegacyKeys(properties: Record<string, string | number>) {
	return Object.fromEntries(
		Object.entries(properties).map(([key, value]) => [key.replace(/^faufil_/, 'navis_'), value]),
	)
}

describe('layer export keys', () => {
	it('are written with the faufil_ prefix only', () => {
		const keys = Object.keys(buildLayerGeoJson(tree, 'root').features[0]?.properties ?? {})
		expect(keys.sort()).toEqual([
			'faufil_calque',
			'faufil_couleur',
			'faufil_description',
			'faufil_epaisseur',
			'faufil_nom',
			'faufil_opacite',
		])
	})

	it('read back a file exported with the former navis_ keys', () => {
		const properties = buildLayerGeoJson(tree, 'root').features[0]?.properties ?? {}
		const legacy = readLayerExportFields(toLayerProperties(withLegacyKeys(properties)))
		expect(legacy).toEqual(readLayerExportFields(toLayerProperties(properties)))
		expect(legacy.layerPath).toEqual(['Comptage', 'Secteurs'])
		expect(legacy.properties).toEqual({})
	})

	it('prefer the faufil_ key when a file carries both', () => {
		const properties = { faufil_nom: 'Mare', navis_nom: 'Ancienne', navis_couleur: '#112233' }
		expect(layerExportValue(properties, 'name')).toBe('Mare')
		expect(layerExportValue(properties, 'color')).toBe('#112233')
		expect(isLayerExportKey('navis_nom')).toBe(true)
		expect(isLayerExportKey('nom')).toBe(false)
	})
})
