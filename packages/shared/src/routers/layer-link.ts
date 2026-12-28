import { db, eq, layerLinks } from '@faufil/db'
import { layerLinkSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { getOperationRole } from '../authorization'
import { layerLinksForUser } from '../public-link-layer-scope'
import { protectedProcedure, router } from '../trpc'

// The state of the Operation's Calques liés (source, date,
// size, running/ready/failed with its message), for the App PC to show and poll.
// Starting an import or a refresh goes through apps/api's `/api/layer-import`
// routes (an upload is not a tRPC call); the PMTiles file itself is served there too.
export const layerLinkRouter = router({
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(layerLinkSchema))
		.query(async ({ ctx, input }) => {
			const role = await getOperationRole(ctx.session, input.operationId)
			if (!role) throw new TRPCError({ code: 'FORBIDDEN' })
			const rows = await layerLinksForUser(
				ctx.session.user.id,
				input.operationId,
				await db.select().from(layerLinks).where(eq(layerLinks.operationId, input.operationId)),
			)
			return rows.map(({ fileRef: _fileRef, sourceOptions: _sourceOptions, ...link }) => link)
		}),
})
