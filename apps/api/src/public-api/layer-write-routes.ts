// Writing layers and their objects, for the QGIS plugin. Every route
// needs `layers:write`; the internal procedures still require Admin or Éditeur, and write
// the Journal in the person's name, as from the App Coordination. One object per call:
// no batch in this version.
import type { z } from 'zod/v4'

import { asJson, route } from './route'
import type { featureSchema, layerSchema } from './schemas'
import { requireFeatureIn, requireLayerIn } from './scope'
import { applicationProcedure } from './trpc'
import {
	createFeatureBodySchema,
	createLayerBodySchema,
	featureDeletedSchema,
	featurePathSchema,
	featureResultSchema,
	layerDeletedSchema,
	layerPathSchema,
	layerResultSchema,
	updateFeatureBodySchema,
	updateLayerBodySchema,
} from './write-schemas'

const LAYER = '/operations/{id}/layers/{layerId}'
const FEATURES = `${LAYER}/features`
const FEATURE = `${FEATURES}/{featureId}` as const

const layerOut = (layer: unknown) => ({ layer: asJson<z.infer<typeof layerSchema>>(layer) })
const featureOut = (feature: unknown) => ({
	feature: asJson<z.infer<typeof featureSchema>>(feature),
})

export const layerWriteRoutes = {
	createLayer: applicationProcedure
		.meta(route('layers:write', '/operations/{id}/layers', 'Create a layer.', 'layers', 'POST'))
		.input(createLayerBodySchema)
		.output(layerResultSchema)
		.mutation(async ({ ctx, input }) => {
			const { id: operationId, ...fields } = input
			if (fields.parentLayerId) await requireLayerIn(operationId, fields.parentLayerId)
			return layerOut(await ctx.internal.layer.create({ operationId, ...fields }))
		}),

	updateLayer: applicationProcedure
		.meta(
			route('layers:write', LAYER, 'Change or move a layer: the fields sent.', 'layers', 'PATCH'),
		)
		.input(updateLayerBodySchema)
		.output(layerResultSchema)
		.mutation(async ({ ctx, input }) => {
			const { id: operationId, layerId, parentLayerId, index, ...changes } = input
			const layer = await requireLayerIn(operationId, layerId)
			if (parentLayerId !== undefined || index !== undefined) {
				const target = parentLayerId === undefined ? layer.parentLayerId : parentLayerId
				if (target) await requireLayerIn(operationId, target)
				await ctx.internal.layer.move({ kind: 'layer', id: layerId, parentLayerId: target, index })
			}
			// Last, so the answer shows the layer where the move put it.
			return layerOut(await ctx.internal.layer.update({ id: layerId, ...changes }))
		}),

	deleteLayer: applicationProcedure
		.meta(route('layers:write', LAYER, 'Delete a layer and all it holds.', 'layers', 'DELETE'))
		.input(layerPathSchema)
		.output(layerDeletedSchema)
		.mutation(async ({ ctx, input }) => {
			await requireLayerIn(input.id, input.layerId)
			return { deleted: await ctx.internal.layer.delete({ id: input.layerId }) }
		}),

	createFeature: applicationProcedure
		.meta(route('layers:write', FEATURES, 'Add an object to a layer.', 'layers', 'POST'))
		.input(createFeatureBodySchema)
		.output(featureResultSchema)
		.mutation(async ({ ctx, input }) => {
			const { id: operationId, ...fields } = input
			await requireLayerIn(operationId, fields.layerId)
			return featureOut(await ctx.internal.layer.createFeature(fields))
		}),

	updateFeature: applicationProcedure
		.meta(route('layers:write', FEATURE, 'Change an object: the fields sent.', 'layers', 'PATCH'))
		.input(updateFeatureBodySchema)
		.output(featureResultSchema)
		.mutation(async ({ ctx, input }) => {
			const { id: operationId, layerId, featureId, ...changes } = input
			await requireFeatureIn(operationId, layerId, featureId)
			return featureOut(await ctx.internal.layer.updateFeature({ id: featureId, ...changes }))
		}),

	deleteFeature: applicationProcedure
		.meta(route('layers:write', FEATURE, 'Delete an object.', 'layers', 'DELETE'))
		.input(featurePathSchema)
		.output(featureDeletedSchema)
		.mutation(async ({ ctx, input }) => {
			await requireFeatureIn(input.id, input.layerId, input.featureId)
			await ctx.internal.layer.deleteFeature({ id: input.featureId })
			return { deleted: { featureId: input.featureId } }
		}),
}
