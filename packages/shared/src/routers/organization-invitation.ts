import {
	and,
	authMembers,
	db,
	eq,
	gt,
	organizationInvitations,
	organizations,
	users,
} from '@faufil/db'
import {
	createOrganizationInvitationInputSchema,
	generateId,
	organizationInvitationSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'
import { assertInvitationPending } from './invitation-status'

import { rejectAgentInvitee } from '../agent-invitee'
import { requireOrgRole } from '../authorization'
import { insertReturning, updateReturning } from '../db-helpers'
import { findLiveOrganization } from '../live-organization'
import { rejectBlockedOrganization } from '../organization-block'
import {
	INVITATION_TTL_MS,
	sendOrganizationInvitationEmail,
} from '../organization-invitation-email'
import { completeAccount, completeAccountInputSchema, isCompletableAccount } from '../shell-account'
import { withTrialInvitationEmail } from '../trial-invitation-quota'
import { protectedProcedure, publicProcedure, router } from '../trpc'

export const organizationInvitationRouter = router({
	list: protectedProcedure
		.input(z.object({ organizationId: z.string().uuid() }))
		.output(z.array(organizationInvitationSchema))
		.query(async ({ ctx, input }) => {
			// Admin and Éditeur only, the people who manage invitations.
			await requireOrgRole(ctx.session, input.organizationId, ['EDITOR', 'ADMIN'])
			return db
				.select()
				.from(organizationInvitations)
				.where(
					and(
						eq(organizationInvitations.organizationId, input.organizationId),
						eq(organizationInvitations.status, 'PENDING'),
					),
				)
		}),

	// An Editor invited themselves (or anyone) with role ADMIN and then
	// accepted, ending up Admin despite updateRole/remove being tightened to
	// ADMIN-only: inviting was the second, un-gated path to the same outcome.
	// Only an Admin may issue an ADMIN invitation; Editors keep inviting at
	// EDITOR/MEMBER.
	create: protectedProcedure
		.input(createOrganizationInvitationInputSchema)
		.output(organizationInvitationSchema)
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(
				ctx.session,
				input.organizationId,
				input.role === 'ADMIN' ? ['ADMIN'] : ['EDITOR', 'ADMIN'],
			)

			const organization = await findLiveOrganization(input.organizationId)
			if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })
			rejectBlockedOrganization(organization)

			const email = input.email.toLowerCase()
			await rejectAgentInvitee(email)
			// Past the trial quota of invitation emails, nothing is written.
			return withTrialInvitationEmail(input.organizationId, email, async () => {
				// Shell account (same precedent as operationInvitationRouter.create) —
				// created immediately if no account matches, so the invitation can
				// reference a real userId from the start.
				const [existingUser] = await db.select().from(users).where(eq(users.email, email))
				if (!existingUser) {
					await db.insert(users).values({
						id: generateId(),
						name: email,
						email,
						emailVerified: false,
					})
				}

				const [existingInvitation] = await db
					.select()
					.from(organizationInvitations)
					.where(
						and(
							eq(organizationInvitations.organizationId, input.organizationId),
							eq(organizationInvitations.email, email),
							eq(organizationInvitations.status, 'PENDING'),
						),
					)

				const expiresAt = new Date(Date.now() + INVITATION_TTL_MS)

				// Either branch's own `.returning()` is the row from here on — nothing else
				// writes to this invitation before `sendInvitationEmail` below, so there's no
				// need for a third, redundant re-select after the if/else settles.
				const row = existingInvitation
					? await updateReturning(
							db
								.update(organizationInvitations)
								.set({ role: input.role, expiresAt })
								.where(eq(organizationInvitations.id, existingInvitation.id))
								.returning(),
						)
					: await insertReturning(
							db
								.insert(organizationInvitations)
								.values({
									id: generateId(),
									organizationId: input.organizationId,
									email,
									role: input.role,
									expiresAt,
									invitedBy: ctx.session.user.id,
								})
								.returning(),
						)

				await sendOrganizationInvitationEmail(row, organization.name)
				return row
			})
		}),

	resend: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(organizationInvitationSchema)
		.mutation(async ({ ctx, input }) => {
			const [invitation] = await db
				.select()
				.from(organizationInvitations)
				.where(eq(organizationInvitations.id, input.id))
			if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })

			await requireOrgRole(ctx.session, invitation.organizationId, ['EDITOR', 'ADMIN'])

			const organization = await findLiveOrganization(invitation.organizationId)
			if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })
			rejectBlockedOrganization(organization)

			const expiresAt = new Date(Date.now() + INVITATION_TTL_MS)
			await withTrialInvitationEmail(invitation.organizationId, invitation.email, async () => {
				await db
					.update(organizationInvitations)
					.set({ expiresAt })
					.where(eq(organizationInvitations.id, invitation.id))
				await sendOrganizationInvitationEmail({ ...invitation, expiresAt }, organization.name)
			})

			const [row] = await db
				.select()
				.from(organizationInvitations)
				.where(eq(organizationInvitations.id, invitation.id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
			return row
		}),

	// Withdraws a still-pending invitation (a mistyped email, typically)
	// instead of leaving the invitee able to accept it and no way to remove the
	// card from the list. Same role gate as resend.
	cancel: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [invitation] = await db
				.select()
				.from(organizationInvitations)
				.where(eq(organizationInvitations.id, input.id))
			if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })

			await requireOrgRole(ctx.session, invitation.organizationId, ['EDITOR', 'ADMIN'])

			assertInvitationPending(invitation)

			await db
				.update(organizationInvitations)
				.set({ status: 'CANCELLED' })
				.where(eq(organizationInvitations.id, invitation.id))
		}),

	// No auth: the accept/decline page must show invitation details before the
	// invitee is necessarily logged in — same precedent as operationInvitation.get.
	get: publicProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(
			organizationInvitationSchema
				.extend({ organizationName: z.string(), isShellAccount: z.boolean() })
				.nullable(),
		)
		.query(async ({ input }) => {
			const [invitation] = await db
				.select()
				.from(organizationInvitations)
				.where(eq(organizationInvitations.id, input.id))
			if (!invitation) return null

			const organization = await findLiveOrganization(invitation.organizationId)
			if (!organization) return null

			const isShellAccount = await isCompletableAccount(invitation.email)
			return { ...invitation, organizationName: organization.name, isShellAccount }
		}),

	accept: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [invitation] = await db
				.select()
				.from(organizationInvitations)
				.where(eq(organizationInvitations.id, input.id))
			if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })
			if (invitation.status !== 'PENDING' || invitation.expiresAt < new Date()) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invitation is no longer pending' })
			}
			if (ctx.session.user.email.toLowerCase() !== invitation.email) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}

			const organization = await findLiveOrganization(invitation.organizationId)
			if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })
			rejectBlockedOrganization(organization)

			// No unique constraint on (organizationId, userId) to target with
			// onConflictDoUpdate (unlike operationMembers) — select-then-branch
			// instead, covering the re-invite-after-removal case.
			const [existingMember] = await db
				.select()
				.from(authMembers)
				.where(
					and(
						eq(authMembers.organizationId, organization.betterAuthOrganizationId),
						eq(authMembers.userId, ctx.session.user.id),
					),
				)
			if (existingMember) {
				await db
					.update(authMembers)
					.set({ organizationRole: invitation.role, membershipStatus: 'ACTIVE' })
					.where(eq(authMembers.id, existingMember.id))
			} else {
				await db.insert(authMembers).values({
					id: generateId(),
					organizationId: organization.betterAuthOrganizationId,
					userId: ctx.session.user.id,
					role: 'member',
					organizationRole: invitation.role,
					membershipStatus: 'ACTIVE',
					createdAt: new Date(),
				})
			}

			await db
				.update(organizationInvitations)
				.set({ status: 'ACCEPTED' })
				.where(eq(organizationInvitations.id, invitation.id))
		}),

	decline: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [invitation] = await db
				.select()
				.from(organizationInvitations)
				.where(eq(organizationInvitations.id, input.id))
			if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })
			assertInvitationPending(invitation)
			if (ctx.session.user.email.toLowerCase() !== invitation.email) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}

			await db
				.update(organizationInvitations)
				.set({ status: 'DECLINED' })
				.where(eq(organizationInvitations.id, invitation.id))
		}),

	// No session possible yet: the secret from the invitation email is the proof.
	completeShellAccount: publicProcedure
		.input(completeAccountInputSchema)
		.output(z.void())
		.mutation(async ({ input }) => {
			const [invitation] = await db
				.select()
				.from(organizationInvitations)
				.where(eq(organizationInvitations.id, input.invitationId))
			if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })
			assertInvitationPending(invitation)
			const { code: secret, name, newPassword } = input
			await completeAccount({ invitation, secret, name, newPassword })
		}),

	// Pending invitations addressed to the current user — mirrors
	// operationInvitation.listMine, surfaced on the same "pending invitations"
	// UI (my-operations-page.tsx's PendingInvitationsSection).
	listMine: protectedProcedure
		.output(z.array(organizationInvitationSchema.extend({ organizationName: z.string() })))
		.query(async ({ ctx }) => {
			const rows = await db
				.select({
					id: organizationInvitations.id,
					organizationId: organizationInvitations.organizationId,
					email: organizationInvitations.email,
					role: organizationInvitations.role,
					status: organizationInvitations.status,
					expiresAt: organizationInvitations.expiresAt,
					invitedBy: organizationInvitations.invitedBy,
					createdAt: organizationInvitations.createdAt,
					updatedAt: organizationInvitations.updatedAt,
					organizationName: organizations.name,
				})
				.from(organizationInvitations)
				.innerJoin(organizations, eq(organizations.id, organizationInvitations.organizationId))
				.where(
					and(
						eq(organizationInvitations.email, ctx.session.user.email.toLowerCase()),
						eq(organizationInvitations.status, 'PENDING'),
						gt(organizationInvitations.expiresAt, new Date()),
					),
				)
			return rows
		}),
})
