import { z } from 'zod'

import { zoneGeometrySchema } from './zone'

// The Zone d'accès of « Mesurer », where a Moyen can go from now on.
// Not the zone théorique: this one avoids the Zones interdites and the dangerous
// POIs. Limits from a load measurement (docs/research/charge-ors-outils-mesure.md).

export const MAP_MEASURE_AREA_MINUTES = [5, 10, 15, 30] as const
export const MAP_MEASURE_AREA_MAX_ASSETS = 30
export const MAP_MEASURE_AREA_MAX_DURATIONS = 3

const minutesSchema = z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30)])
export type MapMeasureAreaMinutes = z.infer<typeof minutesSchema>

export const mapMeasureAccessAreasInputSchema = z.object({
	operationId: z.string().uuid(),
	assetIds: z.array(z.string().uuid()).min(1).max(MAP_MEASURE_AREA_MAX_ASSETS),
	minutes: z
		.array(minutesSchema)
		.min(1)
		.max(MAP_MEASURE_AREA_MAX_DURATIONS)
		.refine((minutes) => new Set(minutes).size === minutes.length, 'duplicate duration'),
})
export type MapMeasureAccessAreasInput = z.infer<typeof mapMeasureAccessAreasInputSchema>

// What PostGIS gives back for a union: one polygon, or several when the zones are apart.
const multiPolygonSchema = z.object({
	type: z.literal('MultiPolygon'),
	coordinates: z.array(z.array(z.array(z.tuple([z.number(), z.number()])).min(4)).min(1)),
})
export const mapMeasureAreaGeometrySchema = z.discriminatedUnion('type', [
	zoneGeometrySchema,
	multiPolygonSchema,
])
export type MapMeasureAreaGeometry = z.infer<typeof mapMeasureAreaGeometrySchema>

// `pending`: still being computed, the app asks again. `unavailable`: ORS stopped, too slow,
// or the point is off its map. `avoidIgnored`: ORS could not build the zone with the zones
// to avoid, and it was built without them. `positionAt`: when the position the zone
// starts from was taken; it can be up to a minute older than the Moyen's last one.
const areaSchema = z.discriminatedUnion('status', [
	z.object({
		minutes: minutesSchema,
		status: z.literal('ok'),
		polygon: zoneGeometrySchema,
		positionAt: z.date(),
		avoidIgnored: z.boolean(),
	}),
	z.object({ minutes: minutesSchema, status: z.literal('pending') }),
	z.object({ minutes: minutesSchema, status: z.literal('unavailable') }),
])
export type MapMeasureArea = z.infer<typeof areaSchema>

// `no_profile`: an aerial or nautical Moyen has no zone. A Moyen without a position
// is left out, as in `mapMeasure.travelTimes`.
const assetAreasSchema = z.discriminatedUnion('status', [
	z.object({ assetId: z.string().uuid(), status: z.literal('ok'), areas: z.array(areaSchema) }),
	z.object({ assetId: z.string().uuid(), status: z.literal('no_profile') }),
])
export type MapMeasureAssetAreas = z.infer<typeof assetAreasSchema>

// Per duration, the zones of every Moyen asked, joined: the app darkens what lies outside.
// `geometry` is null when no zone is ready; `complete` is false while one is pending.
const unionSchema = z.object({
	minutes: minutesSchema,
	geometry: mapMeasureAreaGeometrySchema.nullable(),
	complete: z.boolean(),
})

export const mapMeasureAccessAreasResultSchema = z.object({
	assets: z.array(assetAreasSchema),
	unions: z.array(unionSchema),
})
export type MapMeasureAccessAreasResult = z.infer<typeof mapMeasureAccessAreasResultSchema>
