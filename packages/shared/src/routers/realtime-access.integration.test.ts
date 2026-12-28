import {
	auth,
	db,
	eq,
	operationMembers,
	operationPublicLinks,
	pool,
	sessions,
	users,
} from '@faufil/db'
import type { Alert } from '@faufil/domain'
import { generateId } from '@faufil/domain'
import type { Session, User } from 'better-auth'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

import { type RealtimeEvent, realtimeEventBus } from '../realtime-events'
import { STREAM_ACCESS_TTL_MS } from '../stream-access'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import type { Context } from '../trpc-context'

// A person who loses access to an Operation stops receiving its live events at
// the next event, on both streams, instead of when their connection happens to drop.

afterEach(() => {
	vi.useRealTimers()
})

afterAll(async () => {
	await pool.end()
})

type Stream = 'subscribe' | 'subscribeField'
const STREAMS: Stream[] = ['subscribe', 'subscribeField']

async function open(ctx: Context, stream: Stream, operationId: string) {
	const subscription = await createCaller(ctx).realtime[stream]({ operationId })
	return subscription[Symbol.asyncIterator]() as AsyncIterator<RealtimeEvent>
}

// Both streams let a `poi.deleted` of their Operation through.
function emitMarker(operationId: string): string {
	const id = crypto.randomUUID()
	realtimeEventBus.emit('event', { type: 'poi.deleted', operationId, id })
	return id
}

// Reads first: a stream starts listening on its first `next()`.
async function nextAfterMarker(iterator: AsyncIterator<RealtimeEvent>, operationId: string) {
	const reading = iterator.next()
	emitMarker(operationId)
	return reading
}

async function operationWithMember(ctx?: Context) {
	const admin = await signUpAndAuthenticate()
	const organization = await createOrganizationAs(admin.ctx)
	// TRAINING: the only type a public link is allowed on.
	const operation = await createCaller(admin.ctx).operation.create({
		name: 'Stream access',
		owningOrganizationId: organization.id,
		type: 'TRAINING',
	})
	const member = ctx ? { ctx } : await signUpAndAuthenticate()
	const userId = member.ctx.session?.user.id as string
	await db.insert(operationMembers).values({
		id: generateId(),
		operationId: operation.id,
		userId,
		organizationId: organization.id,
		role: 'MEMBER',
	})
	return { admin: createCaller(admin.ctx), operation, member: member.ctx, userId }
}

// A session presented by a cookie, as App Coordination sends it: `deleteMyAccount`
// resolves the caller from the request headers.
async function cookieContext(): Promise<Context> {
	const email = `realtime-access-${crypto.randomUUID()}@example.test`
	const password = 'correct-horse-battery-staple'
	const signUp = await auth.api.signUpEmail({ body: { email, password, name: 'Stream User' } })
	const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
	const cookie = (response.headers.get('set-cookie') ?? '').split(';')[0] as string
	const token = decodeURIComponent(cookie.split('=')[1] ?? '').split('.')[0] as string
	const [session] = await db.select().from(sessions).where(eq(sessions.token, token))
	if (!session) throw new Error('no session for the cookie')
	return {
		session: { session: session as unknown as Session, user: signUp.user as unknown as User },
		headers: new Headers({ cookie }),
	}
}

describe.each(STREAMS)('realtime.%s: access lost while the stream is open', (stream) => {
	it('a person removed from the Operation receives nothing after the next event', async () => {
		const { admin, operation, member, userId } = await operationWithMember()
		const iterator = await open(member, stream, operation.id)
		expect((await nextAfterMarker(iterator, operation.id)).value?.type).toBe('poi.deleted')

		await admin.operationMember.remove({ operationId: operation.id, userId })
		await expect(nextAfterMarker(iterator, operation.id)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})

	it('a revoked session receives nothing after the next event, with SESSION_REVOKED', async () => {
		const { operation, member } = await operationWithMember()
		const iterator = await open(member, stream, operation.id)
		expect((await nextAfterMarker(iterator, operation.id)).value?.type).toBe('poi.deleted')

		const sessionId = member.session?.session.id as string
		await createCaller(member).session.revokeMine({ sessionId })
		await expect(nextAfterMarker(iterator, operation.id)).rejects.toMatchObject({
			code: 'UNAUTHORIZED',
			cause: expect.objectContaining({ code: 'SESSION_REVOKED' }),
		})
	})

	it('a cut public link receives nothing after the next event', async () => {
		const { admin, operation } = await operationWithMember()
		const link = await admin.operationPublicLink.create({
			operationId: operation.id,
			label: 'Mairie',
		})
		const [row] = await db
			.select({ serviceUserId: operationPublicLinks.serviceUserId })
			.from(operationPublicLinks)
			.where(eq(operationPublicLinks.id, link.id))
		const serviceUserId = row?.serviceUserId as string
		const [serviceUser] = await db.select().from(users).where(eq(users.id, serviceUserId))
		const now = new Date()
		const [session] = await db
			.insert(sessions)
			.values({
				id: generateId(),
				token: generateId(),
				userId: serviceUserId,
				expiresAt: new Date(now.getTime() + 3_600_000),
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		const visitor: Context = {
			session: { session: session as unknown as Session, user: serviceUser as unknown as User },
		}
		const iterator = await open(visitor, stream, operation.id)
		expect((await nextAfterMarker(iterator, operation.id)).value?.type).toBe('poi.deleted')

		await admin.operationPublicLink.revoke({ id: link.id })
		await expect(nextAfterMarker(iterator, operation.id)).rejects.toMatchObject({
			code: 'UNAUTHORIZED',
		})
	})

	it('a deleted account receives nothing after the next event', async () => {
		const ctx = await cookieContext()
		const { operation, member } = await operationWithMember(ctx)
		const iterator = await open(member, stream, operation.id)
		expect((await nextAfterMarker(iterator, operation.id)).value?.type).toBe('poi.deleted')

		await createCaller(member).account.deleteMyAccount()
		await expect(nextAfterMarker(iterator, operation.id)).rejects.toMatchObject({
			code: expect.stringMatching(/^(UNAUTHORIZED|FORBIDDEN)$/),
		})
	})

	it('reads access again within 30 seconds when no signal is sent', async () => {
		const { operation, member, userId } = await operationWithMember()
		const iterator = await open(member, stream, operation.id)
		vi.useFakeTimers({ toFake: ['Date'] })
		expect((await nextAfterMarker(iterator, operation.id)).value?.type).toBe('poi.deleted')

		// A write that sends no signal, like an Organization deleted with its members.
		await db.delete(operationMembers).where(eq(operationMembers.userId, userId))
		vi.setSystemTime(Date.now() + STREAM_ACCESS_TTL_MS - 1_000)
		expect((await nextAfterMarker(iterator, operation.id)).value?.type).toBe('poi.deleted')
		vi.setSystemTime(Date.now() + 1_000)
		await expect(nextAfterMarker(iterator, operation.id)).rejects.toMatchObject({
			code: 'FORBIDDEN',
		})
	})
})

describe('realtime.subscribeField: a Responsable who loses the role', () => {
	function emitAlertOf(operationId: string, userId: string): void {
		const alert = { id: crypto.randomUUID(), operationId, userId } as unknown as Alert
		realtimeEventBus.emit('event', { type: 'alert.changed', operationId, alert })
	}

	// The first of the Alert or the marker behind it says whether the Alert was delivered.
	async function receivesAlertOfOther(iterator: AsyncIterator<RealtimeEvent>, operationId: string) {
		const reading = iterator.next()
		emitAlertOf(operationId, crypto.randomUUID())
		emitMarker(operationId)
		const { value } = await reading
		if (value?.type !== 'alert.changed') return false
		await iterator.next() // the marker
		return true
	}

	it("no longer receives the others' Alertes once lowered to Membre", async () => {
		const { admin, operation, member, userId } = await operationWithMember()
		await admin.operationMember.updateRole({ operationId: operation.id, userId, role: 'EDITOR' })
		const iterator = await open(member, 'subscribeField', operation.id)
		expect(await receivesAlertOfOther(iterator, operation.id)).toBe(true)

		await admin.operationMember.updateRole({ operationId: operation.id, userId, role: 'MEMBER' })
		expect(await receivesAlertOfOther(iterator, operation.id)).toBe(false)
		await iterator.return?.()
	})
})
