import { describe, expect, it } from 'vitest'

import {
	type LayerExportTree,
	buildLayerGeoJson,
	layerExportFileName,
	readLayerExportFields,
	styleOverridesFor,
	summarizeLayerExport,
} from './layer-geojson'
import { toLayerProperties } from './layer-import'

const none = { color: null, strokeWidth: null, fillOpacity: null }

const square = {
	type: 'Polygon' as const,
	coordinates: [
		[
			[4.9, 45.8],
			[5, 45.8],
			[5, 45.9],
			[4.9, 45.8],
		] as [number, number][],
	],
}

const tree: LayerExportTree = {
	layers: [
		{ id: 'root', parentLayerId: null, name: 'Comptage Wetlands', ...none, color: '#6d28d9' },
		{
			id: 'sectors',
			parentLayerId: 'root',
			name: 'Secteurs de comptage',
			...none,
			fillOpacity: 16,
		},
		{ id: 'linked', parentLayerId: 'root', name: 'Haies', ...none },
		{ id: 'other', parentLayerId: null, name: 'Autre', ...none },
	],
	features: [
		{
			layerId: 'root',
			geometry: { type: 'Point' as const, coordinates: [4.95, 45.85] as [number, number] },
			name: 'Point d’écoute 5',
			description: 'Au bord de l’étang',
			properties: { espece: 'héron' },
			...none,
		},
		{
			layerId: 'sectors',
			geometry: square,
			name: 'Secteur A',
			description: '',
			properties: {},
			...none,
			strokeWidth: 4,
		},
		{
			layerId: 'other',
			geometry: square,
			name: 'Ailleurs',
			description: '',
			properties: {},
			...none,
		},
	],
	sources: [{ layerId: 'sectors' }, { layerId: null }],
}

describe('buildLayerGeoJson', () => {
	it('exports the Calque and its sub-Calques with their path and effective style', () => {
		const geojson = buildLayerGeoJson(tree, 'root')
		expect(geojson.type).toBe('FeatureCollection')
		expect(geojson.name).toBe('Comptage Wetlands')
		expect(geojson.features.map((f) => f.properties.faufil_nom)).toEqual([
			'Point d’écoute 5',
			'Secteur A',
		])
		expect(geojson.features[0]?.properties).toEqual({
			espece: 'héron',
			faufil_calque: 'Comptage Wetlands',
			faufil_nom: 'Point d’écoute 5',
			faufil_description: 'Au bord de l’étang',
			faufil_couleur: '#6d28d9',
			faufil_epaisseur: 2,
			faufil_opacite: 20,
		})
		expect(geojson.features[1]?.properties).toMatchObject({
			faufil_calque: 'Comptage Wetlands / Secteurs de comptage',
			faufil_couleur: '#6d28d9',
			faufil_epaisseur: 4,
			faufil_opacite: 16,
		})
	})

	it('leaves out the Objets of a Calque lié', () => {
		const withLinked: LayerExportTree = {
			...tree,
			features: [
				...tree.features,
				{ ...(tree.features[0] as LayerExportTree['features'][number]), layerId: 'linked' },
			],
		}
		expect(buildLayerGeoJson(withLinked, 'root', new Set(['linked'])).features).toHaveLength(2)
	})
})

describe('summarizeLayerExport', () => {
	it('counts Objets by geometry and what stays out', () => {
		expect(summarizeLayerExport(tree, 'root', new Set(['linked']))).toEqual({
			points: 1,
			lines: 0,
			polygons: 1,
			sources: 1,
			linkedLayers: 1,
		})
	})
})

describe('layerExportFileName', () => {
	it('is the Calque name and the local day', () => {
		expect(layerExportFileName('Comptage Wetlands', new Date(2026, 11, 20, 23, 30))).toBe(
			'comptage-wetlands-2026-12-20.geojson',
		)
		expect(layerExportFileName('Étang « nord »', new Date(2026, 0, 2))).toBe(
			'etang-nord-2026-01-02.geojson',
		)
		expect(layerExportFileName('***', new Date(2026, 0, 2))).toBe('calque-2026-01-02.geojson')
	})
})

describe('readLayerExportFields', () => {
	it('reads back what buildLayerGeoJson wrote, as an import sees it', () => {
		const [first, second] = buildLayerGeoJson(tree, 'root').features
		// Through JSON and `toLayerProperties`, like the import does.
		const read = (props: unknown) =>
			readLayerExportFields(toLayerProperties(JSON.parse(JSON.stringify(props))))
		expect(read(first?.properties)).toEqual({
			properties: { espece: 'héron' },
			name: 'Point d’écoute 5',
			description: 'Au bord de l’étang',
			layerPath: ['Comptage Wetlands'],
			style: { color: '#6d28d9', strokeWidth: 2, fillOpacity: 20 },
		})
		expect(read(second?.properties).layerPath).toEqual([
			'Comptage Wetlands',
			'Secteurs de comptage',
		])
	})

	it('treats a file from elsewhere as plain attributes', () => {
		expect(readLayerExportFields({ nom: 'Mare', faufil_epaisseur: 'épais' })).toEqual({
			properties: { nom: 'Mare' },
			name: null,
			description: '',
			layerPath: [],
			style: {},
		})
	})
})

describe('styleOverridesFor', () => {
	it('overrides only what differs from the inherited style', () => {
		expect(
			styleOverridesFor(
				{ color: '#6d28d9', strokeWidth: 4, fillOpacity: 20 },
				{ color: '#6d28d9', strokeWidth: 2, fillOpacity: 20 },
			),
		).toEqual({ color: null, strokeWidth: 4, fillOpacity: null })
	})
})
