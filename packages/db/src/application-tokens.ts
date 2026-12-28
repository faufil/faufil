// What Faufil itself does with an Application's tokens, next to what
// `@better-auth/oauth-provider` does on its own routes.
//
// - `verifyApplicationAccessToken` reads a bearer token for the public API (`/v1`).
//   Nothing else accepts these tokens: they open no session, no tRPC, no `/mcp`.
// - `revokeApplicationAccess` is "Retirer l'accès": the module only deletes the consent,
//   which leaves the refresh token working, so the tokens go too, in one transaction.
// - `revokeAllApplicationAccess` runs on a password change, a reset, and "sign out of
//   every device". Account deletion needs nothing: the rows cascade with the user.
//
// Same hashing as the module (`storeTokens: 'hashed'`): SHA-256, base64url without
// padding, of the token without its prefix.

import { createHash } from 'node:crypto'
import { type Column, and, eq, gt } from 'drizzle-orm'

import {
	APPLICATION_OFFLINE_SCOPE,
	APPLICATION_REVOKED_AUDIT_ACTION,
	generateId,
} from '@faufil/domain'

import { APPLICATION_ACCESS_TOKEN_PREFIX } from './auth-oauth-provider'
import { db } from './db'
import { instanceAuditLog, sessions } from './schema'
import { oauthAccessTokens, oauthClients, oauthConsents, oauthRefreshTokens } from './schema/oauth'

type DbOrTransaction = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0]

export interface VerifiedApplicationToken {
	userId: string
	clientId: string
	// Scopes as granted, `offline_access` included. `toApplicationPermissions` in
	// @faufil/domain keeps the permissions.
	scopes: string[]
}

export function hashApplicationToken(token: string): string {
	return createHash('sha256').update(token).digest('base64url')
}

// The person and scopes behind a valid access token, or `null`: unknown, expired, revoked,
// of a disabled Application, or bound to a browser session that has ended. A token without
// `offline_access` is bound to the sign-in it came from (the module's
// `isSessionBoundRefreshToken`). A signed-out session's row is deleted and `session_id` set
// to null, so a bound token with no session left is refused too.
export async function verifyApplicationAccessToken(
	token: string,
): Promise<VerifiedApplicationToken | null> {
	if (!token.startsWith(APPLICATION_ACCESS_TOKEN_PREFIX)) return null
	const stored = hashApplicationToken(token.slice(APPLICATION_ACCESS_TOKEN_PREFIX.length))
	const [row] = await db
		.select({
			userId: oauthAccessTokens.userId,
			clientId: oauthAccessTokens.clientId,
			scopes: oauthAccessTokens.scopes,
			expiresAt: oauthAccessTokens.expiresAt,
			revoked: oauthAccessTokens.revoked,
			sessionId: oauthAccessTokens.sessionId,
			authorizationCodeId: oauthAccessTokens.authorizationCodeId,
			clientDisabled: oauthClients.disabled,
		})
		.from(oauthAccessTokens)
		.innerJoin(oauthClients, eq(oauthClients.clientId, oauthAccessTokens.clientId))
		.where(eq(oauthAccessTokens.token, stored))
		.limit(1)
	if (!row?.userId || row.revoked || row.clientDisabled) return null
	if (!row.expiresAt || row.expiresAt.getTime() <= Date.now()) return null
	if (isSessionBound(row) && !(row.sessionId && (await isSessionActive(row.sessionId)))) {
		return null
	}
	return { userId: row.userId, clientId: row.clientId, scopes: row.scopes }
}

function isSessionBound(row: {
	scopes: string[]
	sessionId: string | null
	authorizationCodeId: string | null
}): boolean {
	if (row.scopes.includes(APPLICATION_OFFLINE_SCOPE)) return false
	return Boolean(row.sessionId || row.authorizationCodeId)
}

async function isSessionActive(sessionId: string): Promise<boolean> {
	const [session] = await db
		.select({ id: sessions.id })
		.from(sessions)
		.where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date())))
		.limit(1)
	return Boolean(session)
}

async function deleteApplicationRows(
	tx: DbOrTransaction,
	userId: string,
	clientId: string | null,
): Promise<string[]> {
	// `clientId === null`: every Application of the person.
	const only = (column: Column) => (clientId === null ? undefined : eq(column, clientId))
	// Access tokens first: those from a refresh token would cascade anyway, but a token
	// may have no refresh token (granted without `offline_access`).
	await tx
		.delete(oauthAccessTokens)
		.where(and(eq(oauthAccessTokens.userId, userId), only(oauthAccessTokens.clientId)))
	await tx
		.delete(oauthRefreshTokens)
		.where(and(eq(oauthRefreshTokens.userId, userId), only(oauthRefreshTokens.clientId)))
	const consents = await tx
		.delete(oauthConsents)
		.where(and(eq(oauthConsents.userId, userId), only(oauthConsents.clientId)))
		.returning({ clientId: oauthConsents.clientId })
	return consents.map((consent) => consent.clientId)
}

// Consent and tokens of one Application for one person. Returns whether a consent existed.
export async function revokeApplicationAccess(
	userId: string,
	clientId: string,
	tx?: DbOrTransaction,
): Promise<boolean> {
	if (tx) return (await deleteApplicationRows(tx, userId, clientId)).length > 0
	return db.transaction(
		async (inner) => (await deleteApplicationRows(inner, userId, clientId)).length > 0,
	)
}

// Every Application of one person. The consents go too: an accord without a token would
// still be listed in the profile while giving no access. Each withdrawn accord goes to the
// Registre d'instance in the same transaction, with `reason` saying why.
export async function revokeAllApplicationAccess(
	userId: string,
	reason: 'passwordChanged' | 'passwordReset' | 'signedOutEverywhere',
): Promise<void> {
	await db.transaction(async (tx) => {
		const clientIds = await deleteApplicationRows(tx, userId, null)
		if (clientIds.length === 0) return
		await tx.insert(instanceAuditLog).values(
			clientIds.map((clientId) => ({
				id: generateId(),
				actorUserId: userId,
				action: APPLICATION_REVOKED_AUDIT_ACTION,
				targetType: 'application',
				targetId: clientId,
				description: `Accès retiré à l'application ${clientId}`,
				metadata: { origin: 'web', reason },
			})),
		)
	})
}
