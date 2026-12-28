// Révocation d'appareil — lister et tuer une session. Deux
// surfaces, symétriques dans leur forme mais pas dans leur porte : l'utilisateur
// sur ses propres sessions (`listMine`/`revokeMine`), et un Admin d'Organisation
// sur les sessions d'un membre de SA Organisation (`listForOrganizationMember`/
// `revokeForOrganizationMember`, `requireOrgRole(..., ['ADMIN'])` — plus étroit que
// `organizationMember`'s `['EDITOR', 'ADMIN']`, ce geste est réservé
// à l'Admin). L'Instance Manager n'a délibérément aucune procédure ici.
import { and, authMembers, db, eq } from '@faufil/db'
import {
	listOrganizationMemberSessionsInputSchema,
	revokeOrganizationMemberSessionInputSchema,
	revokeSessionInputSchema,
	sessionSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOrgRole } from '../authorization'
import { findLiveOrganization } from '../live-organization'
import { logOrganizationAuditEvent } from '../organization-audit-log'
import { currentSessionToken, listSessionsFor, revokeOtherSessions } from '../session-listing'
import { revokeSession } from '../session-revocation'
import { protectedProcedure, router } from '../trpc'

// Confirms `userId` is an ACTIVE member of `organizationId` before letting an
// Admin list/revoke their sessions — without this, a wrong-but-real `userId`
// would leak another Organization's member's sessions to an Admin who only
// proved rights over their own. Mirrors `requireOrgRole`'s own
// organization/authMembers join (see `authorization.ts`), one step further onto
// the target rather than the caller.
async function requireActiveOrganizationMember(
	organizationId: string,
	userId: string,
): Promise<void> {
	const organization = await findLiveOrganization(organizationId)
	if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })

	const [member] = await db
		.select()
		.from(authMembers)
		.where(
			and(
				eq(authMembers.organizationId, organization.betterAuthOrganizationId),
				eq(authMembers.userId, userId),
			),
		)
	if (!member || member.membershipStatus !== 'ACTIVE') {
		throw new TRPCError({ code: 'NOT_FOUND' })
	}
}

export const sessionRouter = router({
	listMine: protectedProcedure.output(sessionSchema.array()).query(async ({ ctx }) => {
		return listSessionsFor(ctx.session.user.id, currentSessionToken(ctx.session))
	}),

	// Self-scoped: `revokeSession` only matches a row where `userId` equals the
	// caller, so there is structurally no way to revoke someone else's session
	// through this procedure regardless of the `sessionId` supplied.
	revokeMine: protectedProcedure
		.input(revokeSessionInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const revoked = await revokeSession(input.sessionId, ctx.session.user.id)
			if (!revoked) throw new TRPCError({ code: 'NOT_FOUND' })
		}),

	// « Déconnecter les autres »: every session of the caller but the one presenting
	// this request, each leaving the tombstone of `revokeMine`.
	revokeOthersMine: protectedProcedure
		.output(z.object({ revoked: z.number().int() }))
		.mutation(async ({ ctx }) => {
			const currentToken = currentSessionToken(ctx.session)
			if (!currentToken) throw new TRPCError({ code: 'BAD_REQUEST' })
			return { revoked: await revokeOtherSessions(ctx.session.user.id, currentToken) }
		}),

	listForOrganizationMember: protectedProcedure
		.input(listOrganizationMemberSessionsInputSchema)
		.output(sessionSchema.array())
		.query(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN'])
			await requireActiveOrganizationMember(input.organizationId, input.userId)
			return listSessionsFor(input.userId, currentSessionToken(ctx.session))
		}),

	revokeForOrganizationMember: protectedProcedure
		.input(revokeOrganizationMemberSessionInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			await requireOrgRole(ctx.session, input.organizationId, ['ADMIN'])
			await requireActiveOrganizationMember(input.organizationId, input.userId)

			const revoked = await revokeSession(input.sessionId, input.userId)
			if (!revoked) throw new TRPCError({ code: 'NOT_FOUND' })

			await logOrganizationAuditEvent({
				organizationId: input.organizationId,
				actorUserId: ctx.session.user.id,
				targetUserId: input.userId,
				action: 'SESSION_REVOKED',
				description: "Session d'un membre révoquée par un Admin d'Organisation.",
			})
		}),
})
