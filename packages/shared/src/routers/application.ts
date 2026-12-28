// The Applications a person authorized, for the profile section
// « Applications autorisées ». Self-scoped end to end: every query is filtered on
// the caller, so another person's accord is never listed nor revoked, whatever `clientId`.
//
// "Last use" is when the Application last received an access token, which it does at most
// once an hour while it works (a refresh). The module keeps no per-call trace.
import {
	db,
	desc,
	eq,
	max,
	oauthAccessTokens,
	oauthClients,
	oauthConsents,
	revokeApplicationAccess,
} from '@faufil/db'
import {
	APPLICATION_REVOKED_AUDIT_ACTION,
	type AuthorizedApplication,
	authorizedApplicationSchema,
	revokeApplicationInputSchema,
	toApplicationPermissions,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { logInstanceAuditEvent } from '../instance-audit'
import { protectedProcedure, router } from '../trpc'

async function listAuthorizedApplications(userId: string): Promise<AuthorizedApplication[]> {
	const lastToken = db
		.select({
			clientId: oauthAccessTokens.clientId,
			lastUsedAt: max(oauthAccessTokens.createdAt).as('last_used_at'),
		})
		.from(oauthAccessTokens)
		.where(eq(oauthAccessTokens.userId, userId))
		.groupBy(oauthAccessTokens.clientId)
		.as('last_token')

	const rows = await db
		.select({
			clientId: oauthConsents.clientId,
			name: oauthClients.name,
			scopes: oauthConsents.scopes,
			createdAt: oauthConsents.createdAt,
			updatedAt: oauthConsents.updatedAt,
			lastUsedAt: lastToken.lastUsedAt,
		})
		.from(oauthConsents)
		.innerJoin(oauthClients, eq(oauthClients.clientId, oauthConsents.clientId))
		.leftJoin(lastToken, eq(lastToken.clientId, oauthConsents.clientId))
		.where(eq(oauthConsents.userId, userId))
		.orderBy(desc(oauthConsents.updatedAt))

	return rows.map((row) => ({
		clientId: row.clientId,
		name: row.name ?? row.clientId,
		permissions: toApplicationPermissions(row.scopes),
		// The consent is asked again at each sign-in: the latest one counts.
		authorizedAt: row.updatedAt ?? row.createdAt ?? new Date(0),
		lastUsedAt: row.lastUsedAt ?? null,
	}))
}

export const applicationRouter = router({
	listMine: protectedProcedure
		.output(z.array(authorizedApplicationSchema))
		.query(({ ctx }) => listAuthorizedApplications(ctx.session.user.id)),

	// Consent, access tokens and refresh tokens, in one transaction with the register
	// entry: the Application is refused from its next call.
	revoke: protectedProcedure
		.input(revokeApplicationInputSchema)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const userId = ctx.session.user.id
			await db.transaction(async (tx) => {
				const revoked = await revokeApplicationAccess(userId, input.clientId, tx)
				if (!revoked) throw new TRPCError({ code: 'NOT_FOUND' })
				await logInstanceAuditEvent(
					{
						actorUserId: userId,
						action: APPLICATION_REVOKED_AUDIT_ACTION,
						targetType: 'application',
						targetId: input.clientId,
						description: `Accès retiré à l'application ${input.clientId}`,
						origin: ctx.origin,
					},
					tx,
				)
			})
		}),
})
