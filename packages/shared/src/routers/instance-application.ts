// The Instance Manager's page « Applications »: list, declare, disable.
// Rows are written here, server-side, never through the module's client routes, which
// stay closed (auth-oauth-provider.ts, apps/api/src/application-closed-routes.ts).
//
// This router is `protectedProcedure`: neither an instance API key nor an Agent reaches it
// (`requireInstanceManager` refuses an Agent).
import { randomBytes } from 'node:crypto'

import { asc, db, eq, hashApplicationClientSecret, oauthClients } from '@faufil/db'
import {
	APPLICATION_CLIENT_SECRET_PREFIX,
	APPLICATION_DECLARED_AUDIT_ACTION,
	APPLICATION_DISABLED_AUDIT_ACTION,
	APPLICATION_ENABLED_AUDIT_ACTION,
	APPLICATION_OFFLINE_SCOPE,
	type ApplicationKind,
	type DeclaredApplication,
	type InstanceApplication,
	QGIS_APPLICATION_CLIENT_ID,
	declareApplicationInputSchema,
	declaredApplicationSchema,
	generateId,
	instanceApplicationSchema,
	setApplicationDisabledInputSchema,
	toApplicationPermissions,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireInstanceManager } from '../authorization'
import { logInstanceAuditEvent } from '../instance-audit'
import { protectedProcedure, router } from '../trpc'

type ClientRow = typeof oauthClients.$inferSelect

// What the module reads to tell the two kinds apart: a public client authenticates with
// nothing at the token endpoint.
const KIND_SETTINGS: Record<
	ApplicationKind,
	{ tokenEndpointAuthMethod: string; applicationType: string }
> = {
	installed: { tokenEndpointAuthMethod: 'none', applicationType: 'native' },
	web: { tokenEndpointAuthMethod: 'client_secret_basic', applicationType: 'web' },
}

function toInstanceApplication(row: ClientRow): InstanceApplication {
	return {
		clientId: row.clientId,
		name: row.name ?? row.clientId,
		kind: row.tokenEndpointAuthMethod === 'none' ? 'installed' : 'web',
		redirectUris: row.redirectUris,
		permissions: toApplicationPermissions(row.scopes ?? []),
		disabled: row.disabled === true,
		builtIn: row.clientId === QGIS_APPLICATION_CLIENT_ID,
		createdAt: row.createdAt,
	}
}

export const instanceApplicationRouter = router({
	list: protectedProcedure.output(z.array(instanceApplicationSchema)).query(async ({ ctx }) => {
		await requireInstanceManager(ctx.session)
		const rows = await db.select().from(oauthClients).orderBy(asc(oauthClients.createdAt))
		return rows.map(toInstanceApplication)
	}),

	// The clear secret of a website Application is in this response and nowhere else:
	// only its hash is stored.
	declare: protectedProcedure
		.input(declareApplicationInputSchema)
		.output(declaredApplicationSchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			const clientId = generateId()
			const secret = input.kind === 'web' ? randomBytes(32).toString('base64url') : null
			const now = new Date()
			const [row] = await db.transaction(async (tx) => {
				const inserted = await tx
					.insert(oauthClients)
					.values({
						id: clientId,
						clientId,
						clientSecret: secret ? hashApplicationClientSecret(secret) : null,
						name: input.name,
						disabled: false,
						skipConsent: false,
						// `offline_access` lets the Application renew its access.
						scopes: [...input.permissions, APPLICATION_OFFLINE_SCOPE],
						redirectUris: [...new Set(input.redirectUris)],
						...KIND_SETTINGS[input.kind],
						grantTypes: ['authorization_code', 'refresh_token'],
						responseTypes: ['code'],
						requirePKCE: true,
						createdAt: now,
						updatedAt: now,
					})
					.returning()
				await logInstanceAuditEvent(
					{
						actorUserId: ctx.session.user.id,
						origin: ctx.origin,
						action: APPLICATION_DECLARED_AUDIT_ACTION,
						targetType: 'application',
						targetId: clientId,
						description: `Déclaration de l'application « ${input.name} »`,
					},
					tx,
				)
				return inserted
			})
			if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })
			const declared: DeclaredApplication = {
				...toInstanceApplication(row),
				clientSecret: secret ? `${APPLICATION_CLIENT_SECRET_PREFIX}${secret}` : null,
			}
			return declared
		}),

	// Disabling refuses the Application's tokens from their next call
	// (`verifyApplicationAccessToken`) and every new authorization or renewal (the module
	// checks `disabled`). Accords and tokens are kept, so enabling it again restores them.
	setDisabled: protectedProcedure
		.input(setApplicationDisabledInputSchema)
		.output(instanceApplicationSchema)
		.mutation(async ({ ctx, input }) => {
			await requireInstanceManager(ctx.session)
			return db.transaction(async (tx) => {
				const [row] = await tx
					.update(oauthClients)
					.set({ disabled: input.disabled, updatedAt: new Date() })
					.where(eq(oauthClients.clientId, input.clientId))
					.returning()
				if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
				const name = row.name ?? row.clientId
				await logInstanceAuditEvent(
					{
						actorUserId: ctx.session.user.id,
						origin: ctx.origin,
						action: input.disabled
							? APPLICATION_DISABLED_AUDIT_ACTION
							: APPLICATION_ENABLED_AUDIT_ACTION,
						targetType: 'application',
						targetId: row.clientId,
						description: input.disabled
							? `Désactivation de l'application « ${name} »`
							: `Réactivation de l'application « ${name} »`,
					},
					tx,
				)
				return toInstanceApplication(row)
			})
		}),
})
