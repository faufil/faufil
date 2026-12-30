import { z } from 'zod'

import { layerStyleRulesSchema } from './layer-style-rules'
import { MAX_LONG_TEXT_LENGTH, MAX_SHORT_TEXT_LENGTH } from './text-bounds'

// The Calque tree: a Calque (`layers`) holds Objets de
// calque (`layer_features`), sub-Calques and Sources raster (`map_layers`),
// at any depth. Pure rules only here (geometry, style inheritance, cycles,
// subtree counts); persistence and rights live in routers/layer.ts.

// ---------------------------------------------------------------------------
// Geometry (GeoJSON Point / LineString / Polygon, WGS84 [lon, lat])

export const LAYER_MAX_VERTICES = 5000

const lonSchema = z.number().finite().min(-180).max(180)
const latSchema = z.number().finite().min(-90).max(90)
const positionSchema = z.tuple([lonSchema, latSchema])

function isClosedRing(ring: [number, number][]): boolean {
	const first = ring[0]
	const last = ring[ring.length - 1]
	return first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1]
}

export const layerPointGeometrySchema = z.object({
	type: z.literal('Point'),
	coordinates: positionSchema,
})

export const layerLineGeometrySchema = z.object({
	type: z.literal('LineString'),
	// A line needs two distinct endpoints at least.
	coordinates: z.array(positionSchema).min(2).max(LAYER_MAX_VERTICES),
})

export const layerPolygonGeometrySchema = z.object({
	type: z.literal('Polygon'),
	// A ring is closed (first = last) and has three distinct vertices at least,
	// so four positions. Holes are allowed (further rings), each closed too.
	coordinates: z
		.array(
			z
				.array(positionSchema)
				.min(4)
				.max(LAYER_MAX_VERTICES)
				.refine(isClosedRing, { message: 'ring-not-closed' }),
		)
		.min(1),
})

export const layerFeatureGeometrySchema = z.discriminatedUnion('type', [
	layerPointGeometrySchema,
	layerLineGeometrySchema,
	layerPolygonGeometrySchema,
])
export type LayerFeatureGeometry = z.infer<typeof layerFeatureGeometrySchema>

// ---------------------------------------------------------------------------
// Style (color, stroke width, fill opacity), inherited down the tree

export const layerColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/)
export const layerStrokeWidthSchema = z.number().int().min(1).max(20)
export const layerFillOpacitySchema = z.number().int().min(0).max(100)

export interface LayerStyle {
	color: string
	strokeWidth: number
	fillOpacity: number
}

// What a root Calque shows when nothing in its ancestry sets a value.
export const DEFAULT_LAYER_STYLE: LayerStyle = {
	color: '#3b82f6',
	strokeWidth: 2,
	fillOpacity: 20,
}

export interface LayerStyleOverrides {
	color: string | null
	strokeWidth: number | null
	fillOpacity: number | null
}

interface StyledLayerNode extends LayerStyleOverrides {
	id: string
	parentLayerId: string | null
}

// A Calque's own value wins, else its nearest ancestor's, else the default.
// A feature override (when given) wins over all of it, field by field.
export function resolveLayerStyle(
	layers: StyledLayerNode[],
	layerId: string,
	featureOverrides?: LayerStyleOverrides,
): LayerStyle {
	const byId = new Map(layers.map((layer) => [layer.id, layer]))
	const resolved: LayerStyle = { ...DEFAULT_LAYER_STYLE }
	const seen = new Set<string>()
	const filled = { color: false, strokeWidth: false, fillOpacity: false }

	const apply = (source: LayerStyleOverrides) => {
		if (!filled.color && source.color !== null) {
			resolved.color = source.color
			filled.color = true
		}
		if (!filled.strokeWidth && source.strokeWidth !== null) {
			resolved.strokeWidth = source.strokeWidth
			filled.strokeWidth = true
		}
		if (!filled.fillOpacity && source.fillOpacity !== null) {
			resolved.fillOpacity = source.fillOpacity
			filled.fillOpacity = true
		}
	}

	if (featureOverrides) apply(featureOverrides)
	let cursor = byId.get(layerId)
	while (cursor && !seen.has(cursor.id)) {
		seen.add(cursor.id)
		apply(cursor)
		cursor = cursor.parentLayerId ? byId.get(cursor.parentLayerId) : undefined
	}
	return resolved
}

// ---------------------------------------------------------------------------
// Tree rules

interface LayerNode {
	id: string
	parentLayerId: string | null
}

// Moving a Calque under itself or one of its descendants would cut it off the
// tree ("sans cycle"). `newParentId` null = the root.
export function wouldCreateLayerCycle(
	layers: LayerNode[],
	layerId: string,
	newParentId: string | null,
): boolean {
	if (newParentId === null) return false
	const byId = new Map(layers.map((layer) => [layer.id, layer]))
	const seen = new Set<string>()
	let cursor: string | null = newParentId
	while (cursor !== null) {
		if (cursor === layerId) return true
		if (seen.has(cursor)) return false
		seen.add(cursor)
		cursor = byId.get(cursor)?.parentLayerId ?? null
	}
	return false
}

// The Calque and every Calque below it, at any depth.
export function collectLayerSubtreeIds(layers: LayerNode[], rootId: string): Set<string> {
	const children = new Map<string, string[]>()
	for (const layer of layers) {
		if (layer.parentLayerId === null) continue
		const siblings = children.get(layer.parentLayerId) ?? []
		siblings.push(layer.id)
		children.set(layer.parentLayerId, siblings)
	}
	const ids = new Set<string>([rootId])
	const queue = [rootId]
	while (queue.length > 0) {
		const current = queue.pop() as string
		for (const childId of children.get(current) ?? []) {
			if (ids.has(childId)) continue
			ids.add(childId)
			queue.push(childId)
		}
	}
	return ids
}

export const layerDeletionCountSchema = z.object({
	layers: z.number().int().nonnegative(),
	features: z.number().int().nonnegative(),
	sources: z.number().int().nonnegative(),
})
export type LayerDeletionCount = z.infer<typeof layerDeletionCountSchema>

// What deleting `rootId` takes with it: its sub-Calques (the Calque itself not
// counted), and every Objet and Source raster in the whole subtree.
export function countLayerSubtree(
	layers: LayerNode[],
	features: { layerId: string }[],
	sources: { layerId: string | null }[],
	rootId: string,
): LayerDeletionCount {
	const ids = collectLayerSubtreeIds(layers, rootId)
	return {
		layers: ids.size - 1,
		features: features.filter((feature) => ids.has(feature.layerId)).length,
		sources: sources.filter((source) => source.layerId !== null && ids.has(source.layerId)).length,
	}
}

// ---------------------------------------------------------------------------
// Attributes and conversion

export const layerPropertiesSchema = z
	.record(z.string().min(1).max(100), z.string().max(1000))
	.refine((value) => Object.keys(value).length <= 100, { message: 'too-many-properties' })
export type LayerProperties = z.infer<typeof layerPropertiesSchema>

// « clé : valeur », one line per attribute — what a converted Objet keeps of
// its free attributes once it becomes a POI or a Zone.
export function formatLayerProperties(properties: LayerProperties): string {
	return Object.entries(properties)
		.map(([key, value]) => `${key} : ${value}`)
		.join('\n')
}

// The Objet's description followed by its attributes, as one text.
export function describeConvertedFeature(description: string, properties: LayerProperties): string {
	const attributes = formatLayerProperties(properties)
	return [description.trim(), attributes].filter((part) => part !== '').join('\n')
}

// ---------------------------------------------------------------------------
// Rows

export const layerNameSchema = z.string().trim().min(1).max(MAX_SHORT_TEXT_LENGTH)

export const layerSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	parentLayerId: z.string().uuid().nullable(),
	name: z.string().min(1),
	position: z.number().int().nonnegative(),
	// null = inherited from the parent Calque (default style at the root).
	color: layerColorSchema.nullable(),
	strokeWidth: layerStrokeWidthSchema.nullable(),
	fillOpacity: layerFillOpacitySchema.nullable(),
	// Null = every property inherited.
	styleRules: layerStyleRulesSchema.nullable(),
	defaultVisible: z.boolean(),
	createdByUserId: z.string().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type Layer = z.infer<typeof layerSchema>

export const layerFeatureSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	layerId: z.string().uuid(),
	// Unbounded on read, like zoneGeometrySchema: the caps guard new writes.
	geometry: z.union([
		z.object({ type: z.literal('Point'), coordinates: z.tuple([z.number(), z.number()]) }),
		z.object({
			type: z.literal('LineString'),
			coordinates: z.array(z.tuple([z.number(), z.number()])),
		}),
		z.object({
			type: z.literal('Polygon'),
			coordinates: z.array(z.array(z.tuple([z.number(), z.number()]))),
		}),
	]),
	name: z.string(),
	description: z.string(),
	properties: z.record(z.string(), z.string()),
	// Style overrides, null = inherited from the Calque.
	color: layerColorSchema.nullable(),
	strokeWidth: layerStrokeWidthSchema.nullable(),
	fillOpacity: layerFillOpacitySchema.nullable(),
	position: z.number().int().nonnegative(),
	createdByUserId: z.string().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type LayerFeature = z.infer<typeof layerFeatureSchema>

export const mapLayerKindSchema = z.enum(['tiles', 'image'])
export type MapLayerKind = z.infer<typeof mapLayerKindSchema>

// Image calée: four WGS84 corners [lon, lat], in the order top-left,
// top-right, bottom-right, bottom-left.
export const imageCornersSchema = z.tuple([
	positionSchema,
	positionSchema,
	positionSchema,
	positionSchema,
])
export type ImageCorners = z.infer<typeof imageCornersSchema>

// A Source raster as the tree shows it (`map_layers`, kind tiles or image).
export const layerSourceSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	layerId: z.string().uuid().nullable(),
	kind: mapLayerKindSchema,
	name: z.string(),
	sourceLabel: z.string(),
	urlTemplate: z.string(),
	attribution: z.string(),
	legendUrl: z.string().nullable(),
	defaultOpacity: z.number().int(),
	defaultVisible: z.boolean(),
	imageFileRef: z.string().nullable(),
	imageCorners: z
		.array(z.tuple([z.number(), z.number()]))
		.length(4)
		.nullable(),
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
})
export type LayerSource = z.infer<typeof layerSourceSchema>

export const layerTreeSchema = z.object({
	layers: z.array(layerSchema),
	features: z.array(layerFeatureSchema),
	sources: z.array(layerSourceSchema),
})
export type LayerTree = z.infer<typeof layerTreeSchema>

// ---------------------------------------------------------------------------
// Inputs

export const createLayerInputSchema = z.object({
	operationId: z.string().uuid(),
	parentLayerId: z.string().uuid().nullable().optional(),
	name: layerNameSchema,
	color: layerColorSchema.nullable().optional(),
	strokeWidth: layerStrokeWidthSchema.nullable().optional(),
	fillOpacity: layerFillOpacitySchema.nullable().optional(),
	defaultVisible: z.boolean().optional(),
})
export type CreateLayerInput = z.infer<typeof createLayerInputSchema>

// Rename, style and default visibility; null on a style field = back to inherited.
export const updateLayerInputSchema = z.object({
	id: z.string().uuid(),
	name: layerNameSchema.optional(),
	color: layerColorSchema.nullable().optional(),
	strokeWidth: layerStrokeWidthSchema.nullable().optional(),
	fillOpacity: layerFillOpacitySchema.nullable().optional(),
	styleRules: layerStyleRulesSchema.nullable().optional(),
	defaultVisible: z.boolean().optional(),
})
export type UpdateLayerInput = z.infer<typeof updateLayerInputSchema>

export const layerMoveKindSchema = z.enum(['layer', 'feature', 'source'])

// Rank is per kind among the siblings of the target Calque (Calques with
// Calques, Objets with Objets, Sources with Sources); `index` omitted = last.
// An Objet always lives in a Calque, so only a Calque or a Source can go to
// the root (`parentLayerId` null).
export const moveLayerItemInputSchema = z.object({
	kind: layerMoveKindSchema,
	id: z.string().uuid(),
	parentLayerId: z.string().uuid().nullable(),
	index: z.number().int().nonnegative().optional(),
})
export type MoveLayerItemInput = z.infer<typeof moveLayerItemInputSchema>

export const createLayerFeatureInputSchema = z.object({
	layerId: z.string().uuid(),
	geometry: layerFeatureGeometrySchema,
	name: z.string().trim().max(MAX_SHORT_TEXT_LENGTH).default(''),
	description: z.string().max(MAX_LONG_TEXT_LENGTH).default(''),
	properties: layerPropertiesSchema.default({}),
	color: layerColorSchema.nullable().optional(),
	strokeWidth: layerStrokeWidthSchema.nullable().optional(),
	fillOpacity: layerFillOpacitySchema.nullable().optional(),
})
export type CreateLayerFeatureInput = z.input<typeof createLayerFeatureInputSchema>

export const updateLayerFeatureInputSchema = z.object({
	id: z.string().uuid(),
	geometry: layerFeatureGeometrySchema.optional(),
	name: z.string().trim().max(MAX_SHORT_TEXT_LENGTH).optional(),
	description: z.string().max(MAX_LONG_TEXT_LENGTH).optional(),
	properties: layerPropertiesSchema.optional(),
	color: layerColorSchema.nullable().optional(),
	strokeWidth: layerStrokeWidthSchema.nullable().optional(),
	fillOpacity: layerFillOpacitySchema.nullable().optional(),
})
export type UpdateLayerFeatureInput = z.infer<typeof updateLayerFeatureInputSchema>

// A point becomes a POI of `poiTypeId`, a polygon a Zone of `zoneTypeId`;
// the Type has to match the Objet's geometry.
export const convertLayerFeatureInputSchema = z.object({
	id: z.string().uuid(),
	poiTypeId: z.string().uuid().optional(),
	zoneTypeId: z.string().uuid().optional(),
})
export type ConvertLayerFeatureInput = z.infer<typeof convertLayerFeatureInputSchema>

export const updateLayerSourceInputSchema = z.object({
	id: z.string().uuid(),
	defaultVisible: z.boolean(),
})
export type UpdateLayerSourceInput = z.infer<typeof updateLayerSourceInputSchema>
