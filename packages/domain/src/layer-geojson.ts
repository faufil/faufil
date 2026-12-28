import {
	type LayerFeatureGeometry,
	type LayerStyle,
	type LayerStyleOverrides,
	collectLayerSubtreeIds,
	resolveLayerStyle,
} from './layer'
import { LAYER_EXPORT_KEYS, isLayerExportKey, layerExportValue } from './layer-export-keys'
import { withNumericAttributes } from './layer-geojson-numbers'

// A Calque exported as one GeoJSON FeatureCollection: every
// Objet of the Calque and of its sub-Calques, with its own attributes, its
// effective style and its place in the tree. The `faufil_*` keys are what lets
// the app read the file back as it was (name, description, style, sub-Calques);
// any other tool sees them as ordinary attributes. Sources raster carry no
// Objet and stay out, and so do Calques liés, whose data is a tile file.

// Joins the names of a Calque path, from the exported Calque down.
export const LAYER_PATH_SEPARATOR = ' / '

interface ExportLayer extends LayerStyleOverrides {
	id: string
	parentLayerId: string | null
	name: string
}

interface ExportFeature extends LayerStyleOverrides {
	layerId: string
	geometry: LayerFeatureGeometry
	name: string
	description: string
	properties: Record<string, string>
}

export interface LayerExportTree {
	layers: ExportLayer[]
	features: ExportFeature[]
	sources: { layerId: string | null }[]
}

export interface LayerGeoJsonFeature {
	type: 'Feature'
	geometry: LayerFeatureGeometry
	properties: Record<string, string | number>
}

export interface LayerGeoJson {
	type: 'FeatureCollection'
	name: string
	features: LayerGeoJsonFeature[]
}

// Path of `layerId` from `rootId` (included) down, or null when it is not below it.
function pathFrom(
	byId: Map<string, ExportLayer>,
	rootId: string,
	layerId: string,
): string[] | null {
	const names: string[] = []
	const seen = new Set<string>()
	let cursor = byId.get(layerId)
	while (cursor && !seen.has(cursor.id)) {
		seen.add(cursor.id)
		names.unshift(cursor.name)
		if (cursor.id === rootId) return names
		cursor = cursor.parentLayerId ? byId.get(cursor.parentLayerId) : undefined
	}
	return null
}

function exportedFeatures(
	tree: LayerExportTree,
	rootId: string,
	linkedLayerIds: ReadonlySet<string>,
) {
	const ids = collectLayerSubtreeIds(tree.layers, rootId)
	return tree.features.filter(
		(feature) => ids.has(feature.layerId) && !linkedLayerIds.has(feature.layerId),
	)
}

export function buildLayerGeoJson(
	tree: LayerExportTree,
	rootId: string,
	linkedLayerIds: ReadonlySet<string> = new Set(),
): LayerGeoJson {
	const byId = new Map(tree.layers.map((layer) => [layer.id, layer]))
	const features = withNumericAttributes(exportedFeatures(tree, rootId, linkedLayerIds)).map(
		(feature): LayerGeoJsonFeature => {
			const style = resolveLayerStyle(tree.layers, feature.layerId, feature)
			const path = pathFrom(byId, rootId, feature.layerId) ?? []
			return {
				type: 'Feature',
				geometry: feature.geometry,
				properties: {
					...feature.properties,
					[LAYER_EXPORT_KEYS.path]: path.join(LAYER_PATH_SEPARATOR),
					[LAYER_EXPORT_KEYS.name]: feature.name,
					[LAYER_EXPORT_KEYS.description]: feature.description,
					[LAYER_EXPORT_KEYS.color]: style.color,
					[LAYER_EXPORT_KEYS.strokeWidth]: style.strokeWidth,
					[LAYER_EXPORT_KEYS.fillOpacity]: style.fillOpacity,
				},
			}
		},
	)
	return { type: 'FeatureCollection', name: byId.get(rootId)?.name ?? '', features }
}

export interface LayerExportSummary {
	points: number
	lines: number
	polygons: number
	// What the file leaves out: Sources raster (images, tiles) and Calques liés.
	sources: number
	linkedLayers: number
}

export function summarizeLayerExport(
	tree: LayerExportTree,
	rootId: string,
	linkedLayerIds: ReadonlySet<string> = new Set(),
): LayerExportSummary {
	const ids = collectLayerSubtreeIds(tree.layers, rootId)
	const summary = { points: 0, lines: 0, polygons: 0, sources: 0, linkedLayers: 0 }
	for (const feature of exportedFeatures(tree, rootId, linkedLayerIds)) {
		if (feature.geometry.type === 'Point') summary.points++
		else if (feature.geometry.type === 'LineString') summary.lines++
		else summary.polygons++
	}
	summary.sources = tree.sources.filter((s) => s.layerId !== null && ids.has(s.layerId)).length
	summary.linkedLayers = [...ids].filter((id) => linkedLayerIds.has(id)).length
	return summary
}

// « comptage-wetlands-2026-12-20.geojson »: the Calque's name and the day, local time.
export function layerExportFileName(layerName: string, now: Date): string {
	const slug =
		layerName
			.normalize('NFD')
			.replace(/\p{Mn}/gu, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'calque'
	const pad = (value: number) => String(value).padStart(2, '0')
	const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
	return `${slug}-${day}.geojson`
}

// ---------------------------------------------------------------------------
// Reading an exported file back

export interface LayerExportFields {
	// The attributes left once the export keys (`faufil_*`, or `navis_*`) are taken out.
	properties: Record<string, string>
	name: string | null
	description: string
	// Calque names from the exported Calque down; empty when the file carries none.
	layerPath: string[]
	style: Partial<LayerStyle>
}

function readInteger(value: string | undefined, min: number, max: number): number | undefined {
	if (value === undefined || !/^\d+(\.0+)?$/.test(value.trim())) return undefined
	const number = Number(value)
	return number >= min && number <= max ? number : undefined
}

// `properties` as `toLayerProperties` gives them (every value already a string).
export function readLayerExportFields(properties: Record<string, string>): LayerExportFields {
	const rest = Object.fromEntries(Object.entries(properties).filter(([k]) => !isLayerExportKey(k)))
	const field = (key: Parameters<typeof layerExportValue>[1]) => layerExportValue(properties, key)
	const path = field('path')?.trim() ?? ''
	const color = field('color')?.trim()
	const strokeWidth = readInteger(field('strokeWidth'), 1, 20)
	const fillOpacity = readInteger(field('fillOpacity'), 0, 100)
	return {
		properties: rest,
		name: field('name') ?? null,
		description: field('description') ?? '',
		layerPath: path === '' ? [] : path.split(LAYER_PATH_SEPARATOR).map((name) => name.trim()),
		style: {
			...(color && /^#[0-9a-fA-F]{6}$/.test(color) ? { color } : {}),
			...(strokeWidth === undefined ? {} : { strokeWidth }),
			...(fillOpacity === undefined ? {} : { fillOpacity }),
		},
	}
}

// The overrides an Objet needs to look like `wanted` once in a Calque whose own
// style is `inherited`: a field equal to the inherited value stays inherited.
export function styleOverridesFor(
	wanted: Partial<LayerStyle>,
	inherited: LayerStyle,
): LayerStyleOverrides {
	const pick = <K extends keyof LayerStyle>(key: K) => {
		const value = wanted[key]
		return value === undefined || value === inherited[key] ? null : value
	}
	return {
		color: pick('color'),
		strokeWidth: pick('strokeWidth'),
		fillOpacity: pick('fillOpacity'),
	}
}
