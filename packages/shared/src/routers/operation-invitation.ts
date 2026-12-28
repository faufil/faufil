import { and, db, eq, gt, operationInvitations, operations } from '@faufil/db'
import { createOperationInvitationInputSchema, operationInvitationSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { assertInvitationPending } from './invitation-status'

import { requireOperationRole } from '../authorization'
import { findLiveOrganization } from '../live-organization'
import { createOperationInvitation, resendOperationInvitation } from '../operation-invitation-send'
import { joinOperationTx } from '../operation-join'
import { inviterFieldsSchema, trialFieldSchema, withInviterAndTrial } from '../operation-trial'
import { completeAccount, completeAccountInputSchema, isCompletableAccount } from '../shell-account'
import { logSystemEvent } from '../system-journal'
import { assertTrialParticipantCapacity } from '../trial-participant-capacity'
import { protectedProcedure, publicProcedure, router } from '../trpc'
import { cancelOperationInvitation } from './operation-invitation-cancel'

export const operationInvitationRouter = router({
	// Pending invitations of an Operation, beside its members. Admin
	// and Éditeur only, since the list carries invitees' email addresses.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(operationInvitationSchema))
		.query(async ({ ctx, input }) => {
			await requireOperationRole(ctx.session, input.operationId, ['ADMIN', 'EDITOR'])
			return db
				.select()
				.from(operationInvitations)
				.where(
					and(
						eq(operationInvitations.operationId, input.operationId),
						eq(operationInvitations.status, 'PENDING'),
					),
				)
		}),

	create: protectedProcedure
		.input(createOperationInvitationInputSchema)
		.output(operationInvitationSchema)
		.mutation(({ ctx, input }) => createOperationInvitation(ctx.session, input)),

	resend: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(operationInvitationSchema)
		.mutation(({ ctx, input }) => resendOperationInvitation(ctx.session, input.id)),

	cancel: cancelOperationInvitation,

	// No auth: the accept/decline page must show invitation details before the
	// invitee is necessarily logged in — the confidential link id is the
	// authorization, same precedent as §5.1's external-observer links.
	get: publicProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(
			operationInvitationSchema
				.extend({
					operationName: z.string(),
					organizationName: z.string().nullable(),
					isShellAccount: z.boolean(),
				})
				.nullable(),
		)
		.query(async ({ input }) => {
			const [invitation] = await db
				.select()
				.from(operationInvitations)
				.where(eq(operationInvitations.id, input.id))
			if (!invitation) return null

			const [operation] = await db
				.select()
				.from(operations)
				.where(eq(operations.id, invitation.operationId))
			if (!operation) return null

			let organizationName: string | null = null
			if (invitation.organizationId) {
				const organization = await findLiveOrganization(invitation.organizationId)
				organizationName = organization?.name ?? null
			}

			return {
				...invitation,
				operationName: operation.name,
				organizationName,
				isShellAccount: await isCompletableAccount(invitation.email),
			}
		}),

	accept: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [invitation] = await db
				.select()
				.from(operationInvitations)
				.where(eq(operationInvitations.id, input.id))
			if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })
			if (invitation.status !== 'PENDING' || invitation.expiresAt < new Date()) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invitation is no longer pending' })
			}
			if (ctx.session.user.email.toLowerCase() !== invitation.email) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}

			await assertTrialParticipantCapacity(invitation.operationId, {
				role: invitation.role,
				userId: ctx.session.user.id,
				keepsExistingRole: true,
			})

			// Someone already in the Operation keeps their role and Organization;
			// this invitation (and any other pending one to them) becomes ACCEPTED.
			await db.transaction((tx) =>
				joinOperationTx(tx, {
					operationId: invitation.operationId,
					userId: ctx.session.user.id,
					organizationId: invitation.organizationId,
					role: invitation.role,
					attachToOrganization: invitation.attachToOrganization,
				}),
			)

			logSystemEvent({
				operationId: invitation.operationId,
				actorId: ctx.session.user.id,
				code: 'OPERATION_INVITATION_ACCEPTED',
				description: `${invitation.email} a rejoint l'Opération.`,
				visibility: 'OPERATION',
				targetType: 'operationInvitation',
				targetId: invitation.id,
				targetLabel: invitation.email,
			})
		}),

	decline: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [invitation] = await db
				.select()
				.from(operationInvitations)
				.where(eq(operationInvitations.id, input.id))
			if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })
			assertInvitationPending(invitation)
			if (ctx.session.user.email.toLowerCase() !== invitation.email) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}

			await db
				.update(operationInvitations)
				.set({ status: 'DECLINED' })
				.where(eq(operationInvitations.id, invitation.id))

			// Other stations reload their list of people on this line.
			logSystemEvent({
				operationId: invitation.operationId,
				actorId: ctx.session.user.id,
				code: 'OPERATION_INVITATION_DECLINED',
				description: `${invitation.email} a refusé l'invitation.`,
				visibility: 'OPERATION',
				targetType: 'operationInvitation',
				targetId: invitation.id,
				targetLabel: invitation.email,
			})
		}),

	// No session possible yet: the secret from the invitation email is the proof.
	completeShellAccount: publicProcedure
		.input(completeAccountInputSchema)
		.output(z.void())
		.mutation(async ({ input }) => {
			const [invitation] = await db
				.select()
				.from(operationInvitations)
				.where(eq(operationInvitations.id, input.invitationId))
			if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })
			assertInvitationPending(invitation)
			const { code: secret, name, newPassword } = input
			await completeAccount({ invitation, secret, name, newPassword })
		}),

	// Pending invitations addressed to the current user — "Mes Opérations" page.
	listMine: protectedProcedure
		.output(
			z.array(
				operationInvitationSchema.extend({
					operationName: z.string(),
					...inviterFieldsSchema,
					...trialFieldSchema,
				}),
			),
		)
		.query(async ({ ctx }) => {
			const rows = await db
				.select({
					id: operationInvitations.id,
					operationId: operationInvitations.operationId,
					email: operationInvitations.email,
					role: operationInvitations.role,
					organizationId: operationInvitations.organizationId,
					attachToOrganization: operationInvitations.attachToOrganization,
					status: operationInvitations.status,
					expiresAt: operationInvitations.expiresAt,
					invitedBy: operationInvitations.invitedBy,
					createdAt: operationInvitations.createdAt,
					updatedAt: operationInvitations.updatedAt,
					operationName: operations.name,
					owningOrganizationId: operations.owningOrganizationId,
				})
				.from(operationInvitations)
				.innerJoin(operations, eq(operations.id, operationInvitations.operationId))
				.where(
					and(
						eq(operationInvitations.email, ctx.session.user.email.toLowerCase()),
						eq(operationInvitations.status, 'PENDING'),
						gt(operationInvitations.expiresAt, new Date()),
					),
				)
			return withInviterAndTrial(rows)
		}),
})
