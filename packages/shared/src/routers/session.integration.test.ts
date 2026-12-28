import { and, db, eq, organizationAuditLog, pool, sessionTombstones, sessions } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	_createTombstoneForTest,
	isRevokedSessionToken,
	purgeExpiredSessionTombstones,
	purgeExpiredSessions,
	revokeSession,
} from '../session-revocation'
import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'

describe('session router — listMine/revokeMine', () => {
	it("listMine returns the caller's own sessions, flagging the presented one as current", async () => {
		const { ctx } = await signUpAndAuthenticate()

		const listed = await createCaller(ctx).session.listMine()
		expect(listed).toHaveLength(1)
		expect(listed[0]?.isCurrent).toBe(true)
	})

	it("revokeMine kills the caller's own session — it disappears from Better Auth and a re-listing", async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const [session] = await db.select().from(sessions).where(eq(sessions.userId, userId))
		if (!session) throw new Error('no session row')

		await createCaller(ctx).session.revokeMine({ sessionId: session.id })

		const remaining = await db.select().from(sessions).where(eq(sessions.id, session.id))
		expect(remaining).toHaveLength(0)
		expect(await isRevokedSessionToken(session.token)).toBe(true)
	})

	it('revokeMine cannot revoke a session belonging to a different user (NOT_FOUND, not FORBIDDEN — no existence leak)', async () => {
		const { ctx: attackerCtx } = await signUpAndAuthenticate()
		const { userId: victimUserId } = await signUpAndAuthenticate()
		const [victimSession] = await db
			.select()
			.from(sessions)
			.where(eq(sessions.userId, victimUserId))
		if (!victimSession) throw new Error('no victim session row')

		await expect(
			createCaller(attackerCtx).session.revokeMine({ sessionId: victimSession.id }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })

		// Unaffected — still there.
		const stillThere = await db.select().from(sessions).where(eq(sessions.id, victimSession.id))
		expect(stillThere).toHaveLength(1)
	})

	it('revoking an already-revoked session is NOT_FOUND, not a silent success', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const [session] = await db.select().from(sessions).where(eq(sessions.userId, userId))
		if (!session) throw new Error('no session row')

		await createCaller(ctx).session.revokeMine({ sessionId: session.id })
		await expect(
			createCaller(ctx).session.revokeMine({ sessionId: session.id }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})
})

describe('session router — listForOrganizationMember/revokeForOrganizationMember', () => {
	it("an Organization Admin lists and revokes a member's session; an Editor/Member/anonymous cannot", async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { ctx: editorCtx } = await signUpAndAuthenticate()
		await addOrganizationMember(
			org.betterAuthOrganizationId,
			editorCtx.session?.user.id ?? '',
			'EDITOR',
		)

		const { ctx: memberCtx, userId: memberUserId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, memberUserId, 'MEMBER')

		const [memberSession] = await db
			.select()
			.from(sessions)
			.where(eq(sessions.userId, memberUserId))
		if (!memberSession) throw new Error('no member session row')

		// Admin-only, narrower than the usual EDITOR/ADMIN
		// gate: an Editor is FORBIDDEN here even though they can manage members
		// elsewhere in this Organization.
		await expect(
			createCaller(editorCtx).session.listForOrganizationMember({
				organizationId: org.id,
				userId: memberUserId,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await expect(
			createCaller(memberCtx).session.listForOrganizationMember({
				organizationId: org.id,
				userId: memberUserId,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await expect(
			createCaller({ session: null }).session.listForOrganizationMember({
				organizationId: org.id,
				userId: memberUserId,
			}),
		).rejects.toMatchObject({ code: 'UNAUTHORIZED' })

		const listedByAdmin = await createCaller(adminCtx).session.listForOrganizationMember({
			organizationId: org.id,
			userId: memberUserId,
		})
		expect(listedByAdmin.map((s) => s.id)).toContain(memberSession.id)

		await expect(
			createCaller(editorCtx).session.revokeForOrganizationMember({
				organizationId: org.id,
				userId: memberUserId,
				sessionId: memberSession.id,
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		await createCaller(adminCtx).session.revokeForOrganizationMember({
			organizationId: org.id,
			userId: memberUserId,
			sessionId: memberSession.id,
		})

		const remaining = await db.select().from(sessions).where(eq(sessions.id, memberSession.id))
		expect(remaining).toHaveLength(0)
	})

	it('an Admin cannot list/revoke sessions for a userId outside their own Organization (no cross-org leak)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		// A real user, but never a member of `org` — a wrong-but-real userId.
		const { userId: outsiderUserId } = await signUpAndAuthenticate()

		await expect(
			createCaller(adminCtx).session.listForOrganizationMember({
				organizationId: org.id,
				userId: outsiderUserId,
			}),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
	})

	it('revokeForOrganizationMember by an Admin on a member leaves a journalized organizationAuditLog entry', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)

		const { userId: memberUserId } = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, memberUserId, 'MEMBER')
		const [memberSession] = await db
			.select()
			.from(sessions)
			.where(eq(sessions.userId, memberUserId))
		if (!memberSession) throw new Error('no member session row')

		await createCaller(adminCtx).session.revokeForOrganizationMember({
			organizationId: org.id,
			userId: memberUserId,
			sessionId: memberSession.id,
		})

		const auditRows = await db
			.select()
			.from(organizationAuditLog)
			.where(
				and(
					eq(organizationAuditLog.organizationId, org.id),
					eq(organizationAuditLog.targetUserId, memberUserId),
				),
			)
		expect(auditRows).toHaveLength(1)
		expect(auditRows[0]?.actorUserId).toBe(adminUserId)
		expect(auditRows[0]?.action).toBe('SESSION_REVOKED')
	})
})

describe('purgeExpiredSessionTombstones (mirrors purgeExpiredDeviceDebugLogs)', () => {
	it('deletes a tombstone past its captured expiry plus the margin, and keeps one still within it', async () => {
		const { userId } = await signUpAndAuthenticate()
		const now = new Date()

		const staleToken = `stale-${crypto.randomUUID()}`
		const freshToken = `fresh-${crypto.randomUUID()}`
		await _createTombstoneForTest({
			token: staleToken,
			userId,
			expiresAt: new Date(now.getTime() - 48 * 60 * 60 * 1000), // 48h ago
		})
		await _createTombstoneForTest({
			token: freshToken,
			userId,
			expiresAt: new Date(now.getTime() + 60 * 60 * 1000), // 1h from now
		})

		const deleted = await purgeExpiredSessionTombstones(now, 24 * 60 * 60 * 1000)
		expect(deleted).toBeGreaterThanOrEqual(1)

		const staleRemaining = await db
			.select()
			.from(sessionTombstones)
			.where(eq(sessionTombstones.token, staleToken))
		expect(staleRemaining).toHaveLength(0)

		const freshRemaining = await db
			.select()
			.from(sessionTombstones)
			.where(eq(sessionTombstones.token, freshToken))
		expect(freshRemaining).toHaveLength(1)
	})
})

describe('purgeExpiredSessions — Better Auth never purges its own sessions table', () => {
	it('deletes a session past its expiry, and keeps one still live', async () => {
		const { userId } = await signUpAndAuthenticate()
		const now = new Date()

		const expiredId = crypto.randomUUID()
		const liveId = crypto.randomUUID()
		await db.insert(sessions).values({
			id: expiredId,
			token: `expired-${crypto.randomUUID()}`,
			userId,
			expiresAt: new Date(now.getTime() - 60 * 60 * 1000), // 1h ago
			createdAt: now,
			updatedAt: now,
		})
		await db.insert(sessions).values({
			id: liveId,
			token: `live-${crypto.randomUUID()}`,
			userId,
			expiresAt: new Date(now.getTime() + 60 * 60 * 1000), // 1h from now
			createdAt: now,
			updatedAt: now,
		})

		const deleted = await purgeExpiredSessions(now)
		expect(deleted).toBeGreaterThanOrEqual(1)

		const expiredRemaining = await db.select().from(sessions).where(eq(sessions.id, expiredId))
		expect(expiredRemaining).toHaveLength(0)

		const liveRemaining = await db.select().from(sessions).where(eq(sessions.id, liveId))
		expect(liveRemaining).toHaveLength(1)
	})
})

describe('revokeSession — the tombstone lookup apps/api/src/context.ts relies on', () => {
	it('a token never revoked is not found in the tombstone table', async () => {
		expect(await isRevokedSessionToken(`never-revoked-${crypto.randomUUID()}`)).toBe(false)
	})

	it('revoking a session makes its token show up as revoked, and only that token', async () => {
		const { userId } = await signUpAndAuthenticate()
		const [session] = await db.select().from(sessions).where(eq(sessions.userId, userId))
		if (!session) throw new Error('no session row')

		expect(await isRevokedSessionToken(session.token)).toBe(false)
		await revokeSession(session.id, userId)
		expect(await isRevokedSessionToken(session.token)).toBe(true)
		expect(await isRevokedSessionToken(`unrelated-${crypto.randomUUID()}`)).toBe(false)
	})
})
