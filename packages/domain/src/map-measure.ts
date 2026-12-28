import { z } from 'zod'

import type { AssetTypeProfile } from './asset-type'
import { routeGeometrySchema } from './routing'

// The measuring tools of the App Coordination, read-only. Named `mapMeasure`:
// `measure` alone would read as the phone's Mesures. The limits come from the
// load measurement in docs/research/charge-ors-outils-mesure.md.
export * from './map-measure-access-areas'

export const MAP_MEASURE_MAX_POINTS = 25
export const MAP_MEASURE_MAX_ASSETS = 100
// Moyens that get a real itinerary when a target is given, per page.
export const MAP_MEASURE_ROUTED_PAGE = 20

export const mapMeasureModeSchema = z.enum(['foot', 'car'])
export type MapMeasureMode = z.infer<typeof mapMeasureModeSchema>

export function profileOfMapMeasureMode(mode: MapMeasureMode): AssetTypeProfile {
	return mode === 'foot' ? 'pedestrian' : 'vehicle'
}

const pointSchema = z.object({
	lat: z.number().min(-90).max(90),
	lon: z.number().min(-180).max(180),
})

export const mapMeasureRouteInputSchema = z.object({
	operationId: z.string().uuid(),
	mode: mapMeasureModeSchema,
	points: z.array(pointSchema).min(2).max(MAP_MEASURE_MAX_POINTS),
})

const legSchema = z.object({
	geometry: routeGeometrySchema,
	durationSeconds: z.number().nullable(),
	distanceMeters: z.number().nullable(),
})

export const mapMeasureRouteResultSchema = z.discriminatedUnion('status', [
	z.object({ status: z.literal('ok'), legs: z.array(legSchema) }),
	z.object({ status: z.literal('not_found') }),
	z.object({ status: z.literal('unavailable') }),
])
export type MapMeasureRouteResult = z.infer<typeof mapMeasureRouteResultSchema>

export const mapMeasureTargetSchema = z.discriminatedUnion('kind', [
	z.object({ kind: z.literal('poi'), poiId: z.string().uuid() }),
	z.object({ kind: z.literal('asset'), assetId: z.string().uuid() }),
	z.object({ kind: z.literal('point'), lat: pointSchema.shape.lat, lon: pointSchema.shape.lon }),
])
export type MapMeasureTarget = z.infer<typeof mapMeasureTargetSchema>

export const mapMeasureTravelTimesInputSchema = z.object({
	operationId: z.string().uuid(),
	// Every Moyen of the Operation with a position when absent.
	assetIds: z.array(z.string().uuid()).min(1).max(MAP_MEASURE_MAX_ASSETS).optional(),
	target: mapMeasureTargetSchema.optional(),
	// With a target: how many Moyens of the ranking to skip.
	cursor: z.number().int().min(0).optional(),
})
export type MapMeasureTravelTimesInput = z.infer<typeof mapMeasureTravelTimesInputSchema>

// One trip. `null` in a row: no path between the two.
const tripSchema = z.object({ durationSeconds: z.number(), distanceMeters: z.number() })
export type MapMeasureTrip = z.infer<typeof tripSchema>

// `unavailable`: ORS stopped, too slow, or the point is off its map. `no_profile`: an aerial
// or nautical Moyen, which only has the straight-line distance, computed by the app.
// `slopeIgnored`: an ORS matrix has no altitude, so a time on foot is the flat one.
// `avoidIgnored`: ORS failed with the zones to avoid and the values were computed without.
const rowStatusSchema = z.discriminatedUnion('status', [
	z.object({
		status: z.literal('ok'),
		slopeIgnored: z.boolean(),
		avoidIgnored: z.boolean(),
		trips: z.array(tripSchema.nullable()),
	}),
	z.object({ status: z.literal('no_profile') }),
	z.object({ status: z.literal('unavailable') }),
])
export type MapMeasureRow = z.infer<typeof rowStatusSchema>

const placed = { assetId: z.string().uuid(), positionAt: z.date() }

const towardTargetSchema = z.discriminatedUnion('status', [
	z.object({
		...placed,
		status: z.literal('ok'),
		trip: tripSchema.nullable(),
		// The itinerary, for the first Moyens of the ranking only.
		geometry: routeGeometrySchema.nullable(),
		slopeIgnored: z.boolean(),
		avoidIgnored: z.boolean(),
	}),
	z.object({ ...placed, status: z.literal('no_profile') }),
	z.object({ ...placed, status: z.literal('unavailable') }),
])
export type MapMeasureTowardTarget = z.infer<typeof towardTargetSchema>

export const mapMeasureTravelTimesResultSchema = z.discriminatedUnion('status', [
	// No target: row `i` holds the trips from `assets[i]` to every Moyen of `assets`.
	z.object({
		status: z.literal('matrix'),
		assets: z.array(z.object(placed)),
		rows: z.array(rowStatusSchema),
	}),
	// A target: the Moyens of this page, the fastest first.
	z.object({
		status: z.literal('target'),
		assets: z.array(towardTargetSchema),
		nextCursor: z.number().int().nullable(),
	}),
	z.object({ status: z.literal('too_many_assets'), limit: z.number().int() }),
	// A newer request from the same person on the same Operation took this one's place.
	z.object({ status: z.literal('superseded') }),
])
export type MapMeasureTravelTimesResult = z.infer<typeof mapMeasureTravelTimesResultSchema>
