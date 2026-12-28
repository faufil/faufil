// -§7: the bodies `/v1` accepts to write layers, and what it answers.
// Written apart from the internal inputs, like the read schemas; the internal procedure
// still checks its own rules (a closed ring, the number of vertices) after these.
import { z } from 'zod/v4'

import { featureSchema, layerSchema } from './schemas'

const geometrySchema = featureSchema.shape.geometry

const id = z.guid()
const name = z.string().trim().min(1).max(200)
const style = {
	color: z
		.string()
		.regex(/^#[0-9a-fA-F]{6}$/)
		.nullable()
		.optional()
		.meta({ description: '`#rrggbb`, or null to inherit from the parent layer.' }),
	strokeWidth: z.number().int().min(1).max(20).nullable().optional(),
	fillOpacity: z.number().int().min(0).max(100).nullable().optional(),
}
const properties = z.record(z.string().min(1).max(100), z.string().max(1000))

export const layerPathSchema = z.object({ id, layerId: id })
export const featurePathSchema = z.object({ id, layerId: id, featureId: id })

export const createLayerBodySchema = z.object({
	id,
	name,
	parentLayerId: id.nullable().optional(),
	...style,
	defaultVisible: z.boolean().optional(),
})

export const updateLayerBodySchema = z.object({
	...layerPathSchema.shape,
	name: name.optional(),
	...style,
	defaultVisible: z.boolean().optional(),
	parentLayerId: id
		.nullable()
		.optional()
		.meta({ description: 'Moves the layer under this one, or to the root with null.' }),
	index: z
		.number()
		.int()
		.nonnegative()
		.optional()
		.meta({ description: 'Rank among its sibling layers, from 0. Omitted with a move: last.' }),
})

export const createFeatureBodySchema = z.object({
	...layerPathSchema.shape,
	geometry: geometrySchema,
	name: z.string().trim().max(200).optional(),
	description: z.string().max(10_000).optional(),
	properties: properties.optional(),
	...style,
})

export const updateFeatureBodySchema = z.object({
	...featurePathSchema.shape,
	geometry: geometrySchema.optional(),
	name: z.string().trim().max(200).optional(),
	description: z.string().max(10_000).optional(),
	properties: properties.optional(),
	...style,
})

export const layerResultSchema = z.object({ layer: layerSchema })

export const layerDeletedSchema = z.object({
	deleted: z
		.object({
			layers: z.number().int(),
			features: z.number().int(),
			sources: z.number().int(),
		})
		.meta({ description: 'What went with the layer: its sub-layers, objects and sources.' }),
})

export const featureDeletedSchema = z.object({ deleted: z.object({ featureId: id }) })

export const featureResultSchema = z.object({ feature: featureSchema })
