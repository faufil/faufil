import { z } from 'zod'

import { routeGeometrySchema, routeStepSchema } from './routing'
import { tourSchema } from './tour'

// The trip of one planned leg of a Tournée, ending at `poiId`, from the
// previous point (the head's destination, the previous POI, or the Moyen's position).
// `unreachable` = ORS found no path; `unavailable` = not computed (ORS down, unknown
// position, no road routing). The defaults read a row stored without climb or steps.
export const tourLegSchema = z.object({
	poiId: z.string().uuid(),
	status: z.enum(['ok', 'unreachable', 'unavailable']),
	geometry: routeGeometrySchema.nullable(),
	durationSeconds: z.number().nullable(),
	distanceMeters: z.number().nullable(),
	ascentMeters: z.number().nullable().default(null),
	steps: z.array(routeStepSchema).default([]),
})
export type TourLeg = z.infer<typeof tourLegSchema>

export const tourWithLegsSchema = tourSchema.extend({
	// One leg per planned stop, in order. `null` while computed: `tour.changed` follows. Empty
	// for another Organization's Moyen seen by a field account: a leg can start at its Position.
	legs: z.array(tourLegSchema).nullable(),
})
export type TourWithLegs = z.infer<typeof tourWithLegsSchema>
