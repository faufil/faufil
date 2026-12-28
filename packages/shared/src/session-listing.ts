// Révocation d'appareil — what `routers/session.ts` lists, and the
// « Déconnecter les autres » action. Out of the router so it stays a list of doors.
import { and, db, eq, inArray, ne, sessionTombstones, sessions } from '@faufil/db'
import { generateId } from '@faufil/domain'

import { emitStreamAccessChanged } from './stream-access'
import type { Context } from './trpc-context'

type SessionRow = typeof sessions.$inferSelect

function toSessionSummary(row: SessionRow, currentToken: string | null) {
	return {
		id: row.id,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		expiresAt: row.expiresAt,
		ipAddress: row.ipAddress,
		userAgent: row.userAgent,
		userId: row.userId,
		isCurrent: currentToken !== null && row.token === currentToken,
	}
}

// Better Auth's `Session` type carries `token` (the raw value `sessions.token`
// holds) even though it's absent from the trimmed public type surface here — the
// same structural gap the codebase already casts through elsewhere (see
// `router.integration.test.ts`'s `signUpAndAuthenticate`). Isolated to this one
// helper rather than sprinkled per call site.
export function currentSessionToken(session: NonNullable<Context['session']>): string | null {
	return (session.session as unknown as { token: string }).token ?? null
}

export async function listSessionsFor(userId: string, currentToken: string | null) {
	const rows = await db.select().from(sessions).where(eq(sessions.userId, userId))
	return (
		rows
			.map((row) => toSessionSummary(row, currentToken))
			// The device in use first, then the newest.
			.sort(
				(a, b) =>
					Number(b.isCurrent) - Number(a.isCurrent) ||
					b.createdAt.getTime() - a.createdAt.getTime(),
			)
	)
}

// Every session of `userId` but the one holding `keepToken`, each with the tombstone
// `revokeSession` writes (so a phone among them wipes itself), in one transaction. Returns how
// many were revoked.
export async function revokeOtherSessions(userId: string, keepToken: string): Promise<number> {
	const revoked = await db.transaction(async (tx) => {
		const others = await tx
			.select()
			.from(sessions)
			.where(and(eq(sessions.userId, userId), ne(sessions.token, keepToken)))
		if (others.length === 0) return 0

		await tx.insert(sessionTombstones).values(
			others.map((session) => ({
				id: generateId(),
				token: session.token,
				userId: session.userId,
				expiresAt: session.expiresAt,
			})),
		)
		await tx.delete(sessions).where(
			inArray(
				sessions.id,
				others.map((session) => session.id),
			),
		)
		return others.length
	})
	// The streams opened with those sessions end at their next event.
	if (revoked > 0) emitStreamAccessChanged(userId)
	return revoked
}
