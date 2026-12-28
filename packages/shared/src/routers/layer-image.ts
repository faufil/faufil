import { db, eq, mapLayers } from '@faufil/db'
import { placeLayerImageInputSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationRole } from '../authorization'
import { emitLayerChanged } from '../realtime-events'
import { protectedProcedure, router } from '../trpc'

// An Image calée after its upload. The file itself goes
// through apps/api's `/api/layer-images` route (an upload is not a tRPC call),
// which also creates the row; here, « Re-caler » moves its four corners.
export const layerImageRouter = router({
	placeImage: protectedProcedure
		.input(placeLayerImageInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [source] = await db.select().from(mapLayers).where(eq(mapLayers.id, input.id))
			if (!source || source.kind !== 'image') throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOperationRole(ctx.session, source.operationId, ['ADMIN', 'EDITOR'])
			await db
				.update(mapLayers)
				.set({
					imageCorners: input.corners,
					...(input.name === undefined ? {} : { name: input.name }),
					...(input.opacity === undefined ? {} : { defaultOpacity: input.opacity }),
				})
				.where(eq(mapLayers.id, source.id))
			emitLayerChanged(source.operationId)
		}),
})
