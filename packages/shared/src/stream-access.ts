// What lets a live stream (`realtime.subscribe`, `realtime.subscribeField`) keep
// serving its caller. Read once at the opening, it used to hold for the whole connection:
// a person removed from the Operation, whose session was revoked or whose account was
// deleted kept receiving positions, POI and the Journal until the connection dropped.
//
// Two triggers make a stream read it again, before the next event it would deliver:
// - an internal signal, `emitStreamAccessChanged(userId)`, sent by every write that can
//   take access away (member removed, role changed, session revoked, account deleted);
// - a fallback, `STREAM_ACCESS_TTL_MS`, for the writes that send none (an Organization
//   deleted with its members, a hand edit). Same 30 seconds as
//   `OWN_ORGANIZATION_TTL_MS`: never a query per position.
//
// The signal never reaches a client: it is a bus of its own, not `realtimeEventBus`.
import { and, db, eq, gt, sessionTombstones, sessions } from '@faufil/db'
import { SESSION_REVOKED_ERROR_CODE } from '@faufil/domain'
import { createEventBus } from '@faufil/realtime'
import { TRPCError } from '@trpc/server'

import { type OperationMembership, requireOperationMembership } from './authorization'
import type { Context } from './trpc-context'

export const STREAM_ACCESS_TTL_MS = 30_000

const streamAccessBus = createEventBus<{ changed: { userId: string } }>()

// Called after the write has committed, so the stream's re-read sees it.
export function emitStreamAccessChanged(userId: string): void {
	streamAccessBus.emit('changed', { userId })
}

type Session = NonNullable<Context['session']>

// An API key or a `/v1` Application builds its session in memory (empty token): there is
// no `sessions` row to look for, only the membership below.
async function assertSessionAlive(session: Session): Promise<void> {
	const { id, token } = session.session
	if (!token) return
	const [live] = await db
		.select({ id: sessions.id })
		.from(sessions)
		.where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
	if (live) return
	// Not `isRevokedSessionToken`: `session-revocation.ts` imports this module.
	const [tombstone] = await db
		.select({ id: sessionTombstones.id })
		.from(sessionTombstones)
		.where(eq(sessionTombstones.token, token))
	if (tombstone) {
		throw new TRPCError({ code: 'UNAUTHORIZED', cause: { code: SESSION_REVOKED_ERROR_CODE } })
	}
	throw new TRPCError({ code: 'UNAUTHORIZED' })
}

export interface StreamAccess {
	// The caller's membership, read again when a signal or the 30 seconds call for it.
	// Rejects with FORBIDDEN (no longer a member) or UNAUTHORIZED (session gone, with
	// `SESSION_REVOKED` when it was revoked): the stream then ends, and the client does
	// not reconnect (tRPC retries neither code).
	current(): Promise<OperationMembership>
	close(): void
}

// The opening read keeps the membership rule (a non-member gets nothing) and adds no session
// query: the request that opened the stream has just been authenticated.
export function openStreamAccess(session: Session, operationId: string): StreamAccess {
	let membership = requireOperationMembership(session, operationId)
	let readAt = Date.now()
	let stale = false
	const onChanged = ({ userId }: { userId: string }) => {
		if (userId === session.user.id) stale = true
	}
	streamAccessBus.emitter.on('changed', onChanged)
	// A rejection is read through `current()`; this only keeps it from going unhandled.
	membership.catch(() => {})

	return {
		current() {
			if (stale || Date.now() - readAt >= STREAM_ACCESS_TTL_MS) {
				stale = false
				readAt = Date.now()
				membership = assertSessionAlive(session).then(() =>
					requireOperationMembership(session, operationId),
				)
				membership.catch(() => {})
			}
			return membership
		},
		close() {
			streamAccessBus.emitter.off('changed', onChanged)
		},
	}
}
