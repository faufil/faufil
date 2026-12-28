import { notificationContentSchema } from '@faufil/domain'
import { z } from 'zod'

import { readNotificationContent } from '../push/notification-content'
import { protectedProcedure, router } from '../trpc'

export const notificationRouter = router({
	// What the phone writes in a notification whose push carried only
	// `logEntryId`. Same NOT_FOUND for an unknown entry and for a caller it was not sent to.
	content: protectedProcedure
		.input(z.object({ logEntryId: z.string().uuid() }))
		.output(notificationContentSchema)
		.query(({ ctx, input }) => readNotificationContent(input.logEntryId, ctx.session.user.id)),
})
