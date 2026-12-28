// A layer or an object named in a `/v1` address belongs to the Operation of that
// address, else 404. The internal procedures find their Operation from the layer alone;
// these lookups only compare ids and return nothing of the data.
import { db, eq, layerFeatures, layers } from '@faufil/db'
import { TRPCError } from '@trpc/server'

function notFound(what: string): never {
	throw new TRPCError({ code: 'NOT_FOUND', message: `No such ${what} in this Operation.` })
}

export async function requireLayerIn(operationId: string, layerId: string) {
	const [layer] = await db
		.select({ operationId: layers.operationId, parentLayerId: layers.parentLayerId })
		.from(layers)
		.where(eq(layers.id, layerId))
	if (layer?.operationId !== operationId) notFound('layer')
	return layer
}

export async function requireFeatureIn(operationId: string, layerId: string, featureId: string) {
	const [feature] = await db
		.select({ operationId: layerFeatures.operationId, layerId: layerFeatures.layerId })
		.from(layerFeatures)
		.where(eq(layerFeatures.id, featureId))
	if (feature?.operationId !== operationId || feature.layerId !== layerId) notFound('object')
}
