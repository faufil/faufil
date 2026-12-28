// Révocation d'appareil, le levier n°1 de la protection
// anti-compromission de l'App Terrain : tuer une session côté serveur rend son jeton
// inutile pour l'API tout de suite. Ce module porte le mécanisme (jeton présenté, pierre
// tombale, purge) partagé par le routeur `session` et `apps/api/src/context.ts` (la
// logique DB vit ici : `trpc.ts` reste libre de toute dépendance vers `@faufil/db`).
//
// Pourquoi une pierre tombale plutôt qu'un simple `revokedAt` sur `sessions` :
// Better Auth ne connaît qu'une ligne vivante ou absente (son propre
// `revokeSession` fait un `DELETE` pur, `internalAdapter.deleteSession`), donc
// annoter la ligne ne suffit pas — il faut la supprimer, et la pierre tombale
// écrite dans la même transaction est ce qui reste pour répondre `SESSION_REVOKED`
// une fois la ligne disparue (voir `packages/db/src/schema.ts`, `sessionTombstones`).
import { and, db, eq, lt, sessionTombstones, sessions } from '@faufil/db'
import { generateId } from '@faufil/domain'

import { emitStreamAccessChanged } from './stream-access'

// Better Auth signe le jeton qu'il pose en cookie (`better-auth.session_token`)
// et celui que le plugin `bearer` renvoie en header (App Terrain) sous la forme
// `<jeton>.<signature HMAC>` (voir `better-auth/dist/cookies` /
// `.../plugins/bearer`). La valeur qui correspond à `sessions.token` (et donc à
// `session_tombstones.token`) est la partie avant le premier point. On ne
// revérifie pas la signature ici : au pire un jeton forgé/tronqué ne correspond à
// aucune pierre tombale et retombe sur le `401` nu ordinaire, aucune régression
// de sécurité — `SESSION_REVOKED` ne porte aucune donnée, seulement un code.
const BEARER_PREFIX = 'Bearer '
const SESSION_COOKIE_NAME = 'better-auth.session_token'

function stripSignature(raw: string): string {
	const dotIndex = raw.indexOf('.')
	return dotIndex === -1 ? raw : raw.slice(0, dotIndex)
}

function extractCookieValue(cookieHeader: string, name: string): string | null {
	for (const part of cookieHeader.split(';')) {
		const [rawKey, ...rawValueParts] = part.trim().split('=')
		if (rawKey === name) return decodeURIComponent(rawValueParts.join('='))
	}
	return null
}

// Extracts the raw session token a request presented, from either transport
// (App Terrain's `Authorization: Bearer`, App PC's session cookie) — `null` when
// neither is present. Exported for `apps/api/src/context.ts` to call once
// `auth.api.getSession` has already returned `null` for that same request.
export function extractPresentedSessionToken(headers: Headers | undefined): string | null {
	if (!headers) return null

	const authorization = headers.get('authorization')
	if (authorization?.startsWith(BEARER_PREFIX)) {
		return stripSignature(authorization.slice(BEARER_PREFIX.length))
	}

	const cookieHeader = headers.get('cookie')
	if (cookieHeader) {
		const cookieValue = extractCookieValue(cookieHeader, SESSION_COOKIE_NAME)
		if (cookieValue) return stripSignature(cookieValue)
	}

	return null
}

// Whether a presented token corresponds to a tombstone — i.e. was killed by an
// explicit revocation rather than merely expired/never-existed. Called from
// `apps/api/src/context.ts` only when Better Auth already found no live session
// for the request, so this never runs on the (overwhelmingly common) happy path.
export async function isRevokedSessionToken(token: string): Promise<boolean> {
	const [tombstone] = await db
		.select({ id: sessionTombstones.id })
		.from(sessionTombstones)
		.where(eq(sessionTombstones.token, token))
	return Boolean(tombstone)
}

export interface RevokedSession {
	id: string
	userId: string
}

// Kills one session: deletes the live `sessions` row and writes its tombstone in
// the same transaction, so no request can observe a state where the session is
// gone but not yet distinguishable from an ordinary expiry. Returns `null` when
// the session doesn't exist or doesn't belong to `userId` (the caller decides
// whether that's a silent no-op or a `NOT_FOUND`, matching the two call sites'
// different needs — see `routers/session.ts`).
export async function revokeSession(
	sessionId: string,
	userId: string,
): Promise<RevokedSession | null> {
	const revoked = await db.transaction(async (tx) => {
		const [session] = await tx
			.select()
			.from(sessions)
			.where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
		if (!session) return null

		await tx.insert(sessionTombstones).values({
			id: generateId(),
			token: session.token,
			userId: session.userId,
			expiresAt: session.expiresAt,
		})
		await tx.delete(sessions).where(eq(sessions.id, sessionId))

		return { id: session.id, userId: session.userId }
	})
	if (revoked) emitStreamAccessChanged(revoked.userId) // Its open streams end
	return revoked
}

// A tombstone is purgeable once the session it stood in for would have expired
// naturally anyway, plus a margin — past that point the token is dead by
// ordinary expiry and the tombstone has nothing left to teach `apps/api`'s
// context resolution. Mirrors `purgeExpiredDeviceDebugLogs`: a pure,
// injectable-`now` function so a test doesn't have to wait out the real window.
export const SESSION_TOMBSTONE_PURGE_MARGIN_MS = 24 * 60 * 60 * 1000 // 24h

export async function purgeExpiredSessionTombstones(
	now: Date = new Date(),
	marginMs: number = SESSION_TOMBSTONE_PURGE_MARGIN_MS,
): Promise<number> {
	const cutoff = new Date(now.getTime() - marginMs)
	const deleted = await db
		.delete(sessionTombstones)
		.where(lt(sessionTombstones.expiresAt, cutoff))
		.returning({ id: sessionTombstones.id })
	return deleted.length
}

// Better Auth's own `sessions` table has no purge of its own: a session past
// its `expiresAt` is simply never checked again (Better Auth just stops accepting its
// token), so expired rows accumulate forever — 146 110 of them measured in local dev.
// Distinct from `purgeExpiredSessionTombstones` above: that one purges the *revocation*
// tombstones, this one purges Better Auth's own live session rows once
// they're stale, using the `sessions_expires_at_idx` hand-added in migration 0093 (not
// declared in auth-schema.ts, see that migration's comment). Same injectable-`now`
// shape as every other purge in this module.
export async function purgeExpiredSessions(now: Date = new Date()): Promise<number> {
	const deleted = await db
		.delete(sessions)
		.where(lt(sessions.expiresAt, now))
		.returning({ id: sessions.id })
	return deleted.length
}

// Only for the purge test: plants a tombstone already past its `expiresAt`.
export async function _createTombstoneForTest(input: {
	token: string
	userId: string
	expiresAt: Date
}): Promise<void> {
	await db.insert(sessionTombstones).values({ id: generateId(), ...input })
}
