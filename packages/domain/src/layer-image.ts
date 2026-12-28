import { z } from 'zod'

import { imageCornersSchema, layerNameSchema } from './layer'
import { mapLayerOpacitySchema } from './map-layer'

// Image calée: a PNG or JPG uploaded to the server's disk
// and placed by hand by its four corners.

export const MAX_LAYER_IMAGE_BYTES = 20 * 1024 * 1024
// Above this, the file is refused: it guards against a decompression bomb, not
// against an ordinary scanned plan.
export const MAX_LAYER_IMAGE_INPUT_PIXELS = 100_000_000
// The map draws the image as a single GPU texture, and 8192 px is the size every
// desktop browser accepts. A larger image is scaled down to it on upload.
export const MAX_LAYER_IMAGE_SIDE_PX = 8192

export const LAYER_IMAGE_ERROR = [
	'not-an-image',
	'too-large',
	'too-many-pixels',
	// The trial's storage would go past its limit.
	'storage-limit',
] as const
export type LayerImageErrorCode = (typeof LAYER_IMAGE_ERROR)[number]

// What « Valider le calage » sends along with the file (multipart fields).
export const createLayerImageFieldsSchema = z.object({
	operationId: z.string().uuid(),
	name: layerNameSchema,
	parentLayerId: z.string().uuid().nullable(),
	corners: imageCornersSchema,
	opacity: mapLayerOpacitySchema,
})
export type CreateLayerImageFields = z.infer<typeof createLayerImageFieldsSchema>

// « Re-caler »: new corners for an Image calée already on the server, and the
// name and opacity edited in the same panel.
export const placeLayerImageInputSchema = z.object({
	id: z.string().uuid(),
	corners: imageCornersSchema,
	name: layerNameSchema.optional(),
	opacity: mapLayerOpacitySchema.optional(),
})
export type PlaceLayerImageInput = z.infer<typeof placeLayerImageInputSchema>
