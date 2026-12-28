import { z } from 'zod'

import { assetPositionSchema } from './position'

// -§6: where each person or Tracker of a dispersed crew stands, as
// the App Coordination draws it. Empty while the crew is gathered. Never sent to the
// App Terrain, which keeps one point per Moyen.
export const assetCrewPlaceSchema = z.object({
	// `user:<id>` or `tracker:<id>`, stable across readings.
	key: z.string(),
	kind: z.enum(['user', 'tracker']),
	// Null for a deleted account.
	name: z.string().nullable(),
	lat: z.number(),
	lon: z.number(),
	capturedAt: z.date(),
	muted: z.boolean(),
})
export type AssetCrewPlace = z.infer<typeof assetCrewPlaceSchema>

// `position.listCurrent`'s row: the Moyen's position, its names, and its places.
export const currentAssetPositionSchema = assetPositionSchema.extend({
	assetName: z.string(),
	assetTypeName: z.string(),
	places: z.array(assetCrewPlaceSchema),
})
