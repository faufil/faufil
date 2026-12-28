import { db, eq, layerFeatures, layerLinks, layers, mapLayers } from '@faufil/db'
import { buildLayerGeoJson, layerFeatureGeometrySchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationRole } from '../authorization'
import { logSystemEvent } from '../system-journal'
import { protectedProcedure } from '../trpc'

const exportedFeatureSchema = z.object({
	type: z.literal('Feature'),
	geometry: layerFeatureGeometrySchema,
	properties: z.record(z.union([z.string(), z.number()])),
})

// `layer.export`: the GeoJSON of a Calque and its sub-Calques,
// handed back by the same call that writes it into the Journal, as is done
// for the Journal's own export. The browser turns it into the file. Admin and
// Éditeur only, the roles that see the row menu.
export const exportLayerProcedure = protectedProcedure
	.input(z.object({ id: z.string().uuid() }))
	.output(
		z.object({
			type: z.literal('FeatureCollection'),
			name: z.string(),
			features: z.array(exportedFeatureSchema),
		}),
	)
	.mutation(async ({ ctx, input }) => {
		const [layer] = await db.select().from(layers).where(eq(layers.id, input.id))
		if (!layer) throw new TRPCError({ code: 'NOT_FOUND' })
		await requireOperationRole(ctx.session, layer.operationId, ['ADMIN', 'EDITOR'])

		const [layerRows, featureRows, sourceRows, linkRows] = await Promise.all([
			db.select().from(layers).where(eq(layers.operationId, layer.operationId)),
			db.select().from(layerFeatures).where(eq(layerFeatures.operationId, layer.operationId)),
			db
				.select({ layerId: mapLayers.layerId })
				.from(mapLayers)
				.where(eq(mapLayers.operationId, layer.operationId)),
			db
				.select({ layerId: layerLinks.layerId })
				.from(layerLinks)
				.where(eq(layerLinks.operationId, layer.operationId)),
		])
		// A stable order: rank within its Calque, then creation.
		featureRows.sort(
			(a, b) => a.position - b.position || a.createdAt.getTime() - b.createdAt.getTime(),
		)
		const geojson = buildLayerGeoJson(
			{ layers: layerRows, features: featureRows, sources: sourceRows },
			layer.id,
			new Set(linkRows.map((row) => row.layerId)),
		)

		// Awaited, as for the Journal export: the trace is written before the data goes out.
		await logSystemEvent({
			operationId: layer.operationId,
			actorId: ctx.session.user.id,
			code: 'LAYER_EXPORTED',
			description: `Calque « ${layer.name} » exporté en GeoJSON (${geojson.features.length} objet(s)).`,
			visibility: 'OPERATION',
			targetType: 'layer',
			targetId: layer.id,
		})
		return geojson
	})
