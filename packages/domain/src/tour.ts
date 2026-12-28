import { z } from 'zod'

import { poiAssignmentSchema } from './poi-assignment'

// A Tournée is a Moyen's active Dépêche (the head) followed by its POI
// planifiés (`TourStop`, ordered by `rank`). Only the stops are stored.
export const tourStopSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	assetId: z.string().uuid(),
	poiId: z.string().uuid(),
	rank: z.number().int(),
	pinned: z.boolean(),
	createdByUserId: z.string().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type TourStop = z.infer<typeof tourStopSchema>

export const tourSchema = z.object({
	assetId: z.string().uuid(),
	// The active Dépêche (null once arrived or cancelled, until « Naviguer vers le point suivant »).
	head: poiAssignmentSchema.nullable(),
	stops: z.array(tourStopSchema),
})
export type Tour = z.infer<typeof tourSchema>

export const tourListInputSchema = z.object({ operationId: z.string().uuid() })
export const tourAddStopInputSchema = z.object({
	assetId: z.string().uuid(),
	poiId: z.string().uuid(),
})
export const tourStopIdInputSchema = z.object({ id: z.string().uuid() })
// The full new order of the Moyen's planned stops: a permutation of its current ones.
export const tourReorderInputSchema = z.object({
	assetId: z.string().uuid(),
	stopIds: z.array(z.string().uuid()),
})
export const tourAssetInputSchema = z.object({ assetId: z.string().uuid() })
// « Naviguer vers le point suivant ». An App Terrain that queued the gesture
// without network sends what it decided then: the future Dépêche's id, the POI it went to, the
// Dépêche it left and when. Without them (the PC, an older app) the first planned POI goes, now.
export const tourAdvanceInputSchema = tourAssetInputSchema.extend({
	id: z.string().uuid().optional(),
	poiId: z.string().uuid().optional(),
	fromDispatchId: z.string().uuid().optional(),
	startedAt: z.coerce.date().optional(),
})
export const tourDeleteAllInputSchema = z.object({ operationId: z.string().uuid() })
// The CONFLICT message `tour.advance` answers when the Tournée changed under a queued
// gesture: the phone drops the gesture and what followed it, and shows the server's Tournée.
export const TOUR_GESTURE_ABANDONED = 'TOUR_GESTURE_ABANDONED'
