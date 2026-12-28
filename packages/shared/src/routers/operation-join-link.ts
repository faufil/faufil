import { and, assignments, db, eq, isNull, operationJoinLinks, operations } from '@faufil/db'
import { createOperationJoinLinkInputSchema, generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireRow } from '../db-helpers'
import { joinOperationTx } from '../operation-join'
import { getJoinLinkDetails, joinLinkDetailsSchema } from '../operation-join-link-details'
import { requireCanManageOperationMember } from '../operation-member-permission'
import { assertOrganizationNotBlocked, assertOrganizationsNotBlocked } from '../organization-block'
import { requireParticipatingOrganization } from '../participating-organization'
import { emitAssetCreated, emitAssignmentChanged } from '../realtime-events'
import { roleLabel } from '../role-label'
import { logSystemEvent } from '../system-journal'
import { createTemporaryAssetForUserTx, soleOrganizationTeamId } from '../temporary-asset'
import { assertTrialParticipantCapacity } from '../trial-participant-capacity'
import { protectedProcedure, publicProcedure, router } from '../trpc'
import { requireJoinLinkListConditions } from './operation-join-link-list-scope'
import { joinLinkWithCreatorSchema, selectJoinLinksWithCreator } from './operation-join-link-rows'

export const operationJoinLinkRouter = router({
	// Active (non-revoked) Operation Join Links — shown on the operation detail
	// page alongside pending invitations. Unlike operationInvitation.list, a
	// link's id *is* its access secret (join needs nothing else), so
	// the scope guard lives in requireJoinLinkListConditions — see there.
	list: protectedProcedure
		.input(z.object({ operationId: z.string().uuid() }))
		.output(z.array(joinLinkWithCreatorSchema))
		.query(async ({ ctx, input }) => {
			const conditions = await requireJoinLinkListConditions(ctx.session, input.operationId)
			return selectJoinLinksWithCreator(and(...conditions))
		}),

	create: protectedProcedure
		.input(createOperationJoinLinkInputSchema)
		.output(joinLinkWithCreatorSchema)
		.mutation(async ({ ctx, input }) => {
			const [operation] = await db
				.select()
				.from(operations)
				.where(eq(operations.id, input.operationId))
			if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
			await assertOrganizationsNotBlocked(operation.owningOrganizationId, input.organizationId)

			// Same "Éditeur only their own Organization, Admin must choose
			// among participating Organizations" scope as operationInvitation.create,
			// but role is capped below ADMIN always (createOperationJoinLinkInputSchema
			// already excludes it at the type level; requireCanManageOperationMember's
			// own newRole check below is the same guard operationInvitation.create
			// relies on for an Éditeur caller — an Admin caller bypasses it entirely, so
			// the DB CHECK constraint is what actually stops an Admin from generating an
			// Admin-role link, not this call).
			await requireCanManageOperationMember(
				ctx.session,
				input.operationId,
				input.organizationId ?? null,
				undefined,
				input.role,
			)

			await requireParticipatingOrganization(input.operationId, input.organizationId)

			const id = generateId()
			await db.insert(operationJoinLinks).values({
				id,
				operationId: input.operationId,
				organizationId: input.organizationId ?? null,
				role: input.role,
				attachToOrganization: input.attachToOrganization ?? false,
				createdBy: ctx.session.user.id,
			})

			const row = requireRow((await selectJoinLinksWithCreator(eq(operationJoinLinks.id, id)))[0])

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'OPERATION_JOIN_LINK_CREATED',
				description: `Lien de jointure créé (rôle ${roleLabel(row.role)}).`,
				visibility: 'OPERATION',
				targetType: 'operationJoinLink',
				targetId: row.id,
				targetLabel: row.role,
			})
			return row
		}),

	revoke: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(joinLinkWithCreatorSchema)
		.mutation(async ({ ctx, input }) => {
			const [link] = await db
				.select()
				.from(operationJoinLinks)
				.where(eq(operationJoinLinks.id, input.id))
			if (!link) throw new TRPCError({ code: 'NOT_FOUND' })

			await requireCanManageOperationMember(
				ctx.session,
				link.operationId,
				link.organizationId,
				undefined,
				link.role,
			)

			await db
				.update(operationJoinLinks)
				.set({ revokedAt: new Date() })
				.where(eq(operationJoinLinks.id, link.id))

			const [row] = await selectJoinLinksWithCreator(eq(operationJoinLinks.id, link.id))
			if (!row) throw new TRPCError({ code: 'NOT_FOUND' })

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: 'OPERATION_JOIN_LINK_REVOKED',
				description: `Lien de jointure révoqué (rôle ${roleLabel(row.role)}).`,
				visibility: 'OPERATION',
				targetType: 'operationJoinLink',
				targetId: row.id,
				targetLabel: row.role,
			})
			return row
		}),

	// No auth: the confirm ("Rejoindre") screen must be able to show the
	// Operation/Organization/role a link points at as soon as the deep link is
	// opened — same "confidential id is the authorization" precedent as
	// operationInvitation.get. Deliberately unguarded: unlike `list`,
	// `get` only works for someone who already holds the link's own uuid, so
	// gating it would protect nothing further while breaking the deep link.
	get: publicProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(joinLinkDetailsSchema.nullable())
		.query(({ input }) => getJoinLinkDetails(input.id)),

	// The actual "Rejoindre" action, called only after the confirm screen's
	// explicit consent gesture (scanning/opening the link is never
	// itself sufficient consent). Reusable: never marks the link consumed, unlike
	// operationInvitation.accept's PENDING → ACCEPTED transition.
	join: protectedProcedure
		.input(z.object({ id: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [link] = await db
				.select()
				.from(operationJoinLinks)
				.where(eq(operationJoinLinks.id, input.id))
			if (!link) throw new TRPCError({ code: 'NOT_FOUND' })
			if (link.revokedAt) {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'This join link has been revoked' })
			}

			const [operation] = await db
				.select()
				.from(operations)
				.where(eq(operations.id, link.operationId))
			if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
			await assertOrganizationNotBlocked(operation.owningOrganizationId)
			if (operation.status === 'CLOSED') {
				throw new TRPCError({ code: 'BAD_REQUEST', message: 'This Operation is closed' })
			}

			await assertTrialParticipantCapacity(link.operationId, {
				role: link.role,
				userId: ctx.session.user.id,
				keepsExistingRole: true,
			})

			// The membership write and the auto-created temporary Moyen share one
			// transaction — the promise "immédiatement actif sur la carte" must not be
			// able to half-apply (a member row with no Moyen, or vice versa).
			const temporaryMoyen = await db.transaction(async (tx) => {
				// Someone already in the Operation keeps their role and Organization.
				const heldRole = await joinOperationTx(tx, {
					operationId: link.operationId,
					userId: ctx.session.user.id,
					organizationId: link.organizationId,
					role: link.role,
					attachToOrganization: link.attachToOrganization,
				})

				// The joiner becomes immediately active on the map via an
				// auto-created `temporary` personal Moyen (name = their name, sans Équipe),
				// reusing the exact drag & drop mechanism. Two guards:
				//  - Only a User whose role places them on the map: never OBSERVER, which is
				//    watch-only even when the link carries an Organization, and the
				//    link's Organization is the Asset's required owning Org.
				//  - Never a second Moyen: if the User already has an active assignment in
				//    this Operation (rare — e.g. re-opening a still-valid link, or an Admin
				//    pre-placed them), keep it rather than reassigning.
				if (heldRole === 'OBSERVER' || !link.organizationId) return null
				const [existing] = await tx
					.select({ id: assignments.id })
					.from(assignments)
					.where(
						and(
							eq(assignments.operationId, link.operationId),
							eq(assignments.userId, ctx.session.user.id),
							isNull(assignments.endedAt),
						),
					)
				if (existing) return null

				// L'unique Équipe de l'Organisation du lien, s'il n'y en a qu'une.
				const soleTeamId = await soleOrganizationTeamId(tx, link.operationId, link.organizationId)

				return createTemporaryAssetForUserTx(tx, {
					operationId: link.operationId,
					organizationId: link.organizationId,
					userId: ctx.session.user.id,
					teamId: soleTeamId,
				})
			})

			logSystemEvent({
				operationId: link.operationId,
				actorId: ctx.session.user.id,
				code: 'OPERATION_JOIN_LINK_JOINED',
				description: `${ctx.session.user.email} a rejoint l'Opération via un lien de jointure.`,
				visibility: 'OPERATION',
				targetType: 'operationJoinLink',
				targetId: link.id,
				targetLabel: link.role,
			})

			// Emitted only after commit — a rolled-back join must never leak a phantom
			// Asset onto the realtime channel. Both events so an Équipes/map panel
			// listening to either alone still shows the new joiner immediately.
			if (temporaryMoyen) {
				emitAssetCreated(temporaryMoyen.asset)
				emitAssignmentChanged({
					operationId: temporaryMoyen.assignment.operationId,
					userId: temporaryMoyen.assignment.userId,
					assetId: temporaryMoyen.assignment.assetId,
				})
			}
		}),
})
