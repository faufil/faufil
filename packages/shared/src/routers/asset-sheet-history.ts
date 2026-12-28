import {
	assetSheetCursorSchema,
	assetSheetEventKindSchema,
	assetSheetEventSchema,
	assetSheetPersonSchema,
	assetSheetStatusSegmentSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { ASSET_EVENTS_PAGE_SIZE, listAssetEvents } from '../asset-sheet/events'
import { readPerson } from '../asset-sheet/person'
import { readStatusSegments } from '../asset-sheet/status'
import { requireOperationMembership } from '../authorization'
import { protectedProcedure, router } from '../trpc'
import { requireTripReader } from './asset-sheet'
import { isPublicLinkServiceUser } from './message-attachment-rows'

// The past of a Moyen and of a person, beside its Trajets.
// Events and statuses for the Rejeu roles; a person's sheet for any member. Never the
// public link.

const assetInput = z.object({ operationId: z.string().uuid(), assetId: z.string().uuid() })

export const assetSheetHistoryRouter = router({
	listEvents: protectedProcedure
		.input(
			assetInput.extend({
				kinds: z.array(assetSheetEventKindSchema).optional(),
				cursor: assetSheetCursorSchema.optional(),
				limit: z.number().int().min(1).max(ASSET_EVENTS_PAGE_SIZE).default(ASSET_EVENTS_PAGE_SIZE),
			}),
		)
		.output(
			z.object({
				events: z.array(assetSheetEventSchema),
				nextCursor: z.object({ at: z.date(), id: z.string() }).nullable(),
			}),
		)
		.query(async ({ ctx, input }) => {
			await requireTripReader(ctx.session, input.operationId, input.assetId)
			const viewer = await requireOperationMembership(ctx.session, input.operationId)
			return listAssetEvents({
				...input,
				userId: ctx.session.user.id,
				viewerOrganizationId: viewer.organizationId,
			})
		}),

	statusSegments: protectedProcedure
		// `z.coerce.date()`: no data transformer, a browser sends an ISO string.
		.input(assetInput.extend({ since: z.coerce.date(), until: z.coerce.date() }))
		.output(z.array(assetSheetStatusSegmentSchema))
		.query(async ({ ctx, input }) => {
			await requireTripReader(ctx.session, input.operationId, input.assetId)
			if (input.until <= input.since) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'until must follow since' })
			}
			return readStatusSegments({ ...input, now: new Date() })
		}),

	getPerson: protectedProcedure
		.input(z.object({ operationId: z.string().uuid(), userId: z.string().min(1) }))
		.output(assetSheetPersonSchema)
		.query(async ({ ctx, input }) => {
			const viewer = await requireOperationMembership(ctx.session, input.operationId)
			if (await isPublicLinkServiceUser(ctx.session.user.id)) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}
			return readPerson({ ...input, viewerRole: viewer.role })
		}),
})
