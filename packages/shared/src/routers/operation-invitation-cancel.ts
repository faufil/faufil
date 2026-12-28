import { db, eq, operationInvitations } from '@faufil/db'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireCanManageOperationMember } from '../operation-member-permission'
import { protectedProcedure } from '../trpc'
import { assertInvitationPending } from './invitation-status'

// On the model of organizationInvitation.cancel, with the same rights as
// operationInvitation.resend. A cancelled invitation leaves the pending list, and
// its e-mailed link no longer opens anything (accept and resend both require
// PENDING).
export const cancelOperationInvitation = protectedProcedure
	.input(z.object({ id: z.string().uuid() }))
	.output(z.void())
	.mutation(async ({ ctx, input }) => {
		const [invitation] = await db
			.select()
			.from(operationInvitations)
			.where(eq(operationInvitations.id, input.id))
		if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })

		await requireCanManageOperationMember(
			ctx.session,
			invitation.operationId,
			invitation.organizationId,
			undefined,
			invitation.role,
		)

		assertInvitationPending(invitation)

		await db
			.update(operationInvitations)
			.set({ status: 'CANCELLED' })
			.where(eq(operationInvitations.id, invitation.id))
	})
