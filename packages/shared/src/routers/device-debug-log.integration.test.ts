import { db, deviceDebugLogs, eq, instanceAuditLog, instanceManagers, pool, users } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { purgeExpiredDeviceDebugLogs } from '../device-debug-log-retention'
import { createCaller, lastHours, signUpAndAuthenticate } from '../testing/router-harness'
import type { Context } from '../trpc-context'

afterAll(async () => {
	await pool.end()
})

async function makeInstanceManager(): Promise<Context> {
	const { userId, ctx } = await signUpAndAuthenticate()
	await db.insert(instanceManagers).values({ userId })
	return ctx
}

function validUpload(overrides: Record<string, unknown> = {}) {
	return {
		platform: 'android' as const,
		appVersion: 'abc1234',
		osVersion: '14',
		fromSeq: 100,
		toSeq: 142,
		log: '[10:00:00.000Z] INFO: position report sent (85 ms)',
		...overrides,
	}
}

async function rowById(id: string) {
	const [row] = await db.select().from(deviceDebugLogs).where(eq(deviceDebugLogs.id, id))
	return row
}

describe('deviceDebugLog.ingest', () => {
	it('stores an authenticated upload with its device + user context and sequence window', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()

		const { id } = await createCaller(ctx).deviceDebugLog.ingest(validUpload())

		const row = await rowById(id)
		expect(row).toBeDefined()
		expect(row?.userId).toBe(userId)
		expect(row?.userLabel).toBe('Router Test User')
		expect(row?.platform).toBe('android')
		expect(row?.osVersion).toBe('14')
		expect(row?.appVersion).toBe('abc1234')
		expect(row?.fromSeq).toBe(100)
		expect(row?.toSeq).toBe(142)
		expect(row?.log).toContain('position report sent')
		expect(row?.createdAt).toBeInstanceOf(Date)
	})

	it('rejects an unauthenticated upload', async () => {
		const anonymousCtx: Context = { session: null }
		await expect(createCaller(anonymousCtx).deviceDebugLog.ingest(validUpload())).rejects.toThrow(
			/UNAUTHORIZED/,
		)
	})

	it('refuses an over-cap upload with a readable error instead of truncating it', async () => {
		const { ctx } = await signUpAndAuthenticate()
		// One byte past the 200 KB ceiling — the zod max on `log`.
		const tooBig = 'x'.repeat(200_001)

		await expect(
			createCaller(ctx).deviceDebugLog.ingest(validUpload({ log: tooBig })),
		).rejects.toThrow()

		// Nothing was persisted — a refusal, never a silent truncation.
		const rows = await db.select().from(deviceDebugLogs).where(eq(deviceDebugLogs.log, tooBig))
		expect(rows).toHaveLength(0)
	})

	it("keeps the upload after the uploader's account is deleted (no foreign key)", async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const { id } = await createCaller(ctx).deviceDebugLog.ingest(validUpload())

		// Hard-delete the account; a cascade would take the row with it if there were
		// an FK — there deliberately is none.
		await db.delete(users).where(eq(users.id, userId))

		const row = await rowById(id)
		expect(row).toBeDefined()
		expect(row?.userId).toBe(userId)
		expect(row?.userLabel).toBe('Router Test User')
	})

	it('throttles a caller that exceeds the per-user rate limit', async () => {
		const { ctx } = await signUpAndAuthenticate()
		// The limiter allows 10 uploads / minute / user; the 11th within the window is
		// refused with a distinct, retryable code — never a silent drop.
		for (let i = 0; i < 10; i++) {
			await createCaller(ctx).deviceDebugLog.ingest(validUpload({ log: `entry ${i}` }))
		}
		// The refusal carries tRPC's TOO_MANY_REQUESTS code (asserted directly) and a
		// readable message; `.rejects.toThrow` matches the message, so check both.
		await expect(
			createCaller(ctx).deviceDebugLog.ingest(validUpload({ log: 'over the limit' })),
		).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' })
	})
})

describe('deviceDebugLog.list — Instance Manager read', () => {
	it('refuses any caller who is not an Instance Manager', async () => {
		const { ctx } = await signUpAndAuthenticate()
		await expect(createCaller(ctx).deviceDebugLog.list({})).rejects.toThrow(/FORBIDDEN/)
	})

	it('lets an Instance Manager read, filtered by uploader and by time window', async () => {
		const { userId: authorId, ctx: authorCtx } = await signUpAndAuthenticate()
		const { userId: otherId, ctx: otherCtx } = await signUpAndAuthenticate()
		const imCtx = await makeInstanceManager()

		const recent = await createCaller(authorCtx).deviceDebugLog.ingest(
			validUpload({ log: 'recent from author' }),
		)
		const old = await createCaller(authorCtx).deviceDebugLog.ingest(
			validUpload({ log: 'old from author' }),
		)
		await createCaller(otherCtx).deviceDebugLog.ingest(validUpload({ log: 'from someone else' }))

		// Backdate one of the author's rows far into the past.
		const oldDate = new Date('2020-01-01T00:00:00Z')
		await db
			.update(deviceDebugLogs)
			.set({ createdAt: oldDate })
			.where(eq(deviceDebugLogs.id, old.id))

		// Filter by uploader: only this author's two rows, newest first.
		const byUser = await createCaller(imCtx).deviceDebugLog.list({ userId: authorId })
		expect(byUser.map((r) => r.id).sort()).toEqual([recent.id, old.id].sort())
		expect(byUser.every((r) => r.userId === authorId)).toBe(true)
		expect(byUser.some((r) => r.userId === otherId)).toBe(false)

		// Filter by time window: exclude the backdated row.
		const windowed = await createCaller(imCtx).deviceDebugLog.list({
			userId: authorId,
			from: new Date('2021-01-01T00:00:00Z'),
		})
		expect(windowed.map((r) => r.id)).toEqual([recent.id])

		// The upper bound is exclusive: a window ending before now excludes the recent row.
		const before = await createCaller(imCtx).deviceDebugLog.list({
			userId: authorId,
			to: new Date('2021-01-01T00:00:00Z'),
		})
		expect(before.map((r) => r.id)).toEqual([old.id])
	})
})

describe('device debug-log retention purge', () => {
	it('deletes rows past 30 days and keeps newer ones — tested without waiting 30 days', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const fresh = await createCaller(ctx).deviceDebugLog.ingest(validUpload({ log: 'fresh' }))
		const stale = await createCaller(ctx).deviceDebugLog.ingest(validUpload({ log: 'stale' }))

		const now = new Date('2026-06-01T00:00:00Z')
		// `fresh` is 10 days old, `stale` is 40 days old, relative to `now`.
		await db
			.update(deviceDebugLogs)
			.set({ createdAt: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000) })
			.where(eq(deviceDebugLogs.id, fresh.id))
		await db
			.update(deviceDebugLogs)
			.set({ createdAt: new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000) })
			.where(eq(deviceDebugLogs.id, stale.id))

		const deleted = await purgeExpiredDeviceDebugLogs(now)
		expect(deleted).toBeGreaterThanOrEqual(1)

		expect(await rowById(stale.id)).toBeUndefined()
		expect(await rowById(fresh.id)).toBeDefined()
	})
})

// The Supervision drill-down's read. Reading a named person's technical log is
// more intrusive than reading their device band, so it is audited under its own code —
// and the two absences it can report call for opposite conclusions.
describe('deviceDebugLog.listForTracker', () => {
	async function seedUpload(userId: string, createdAt: Date, log = 'ligne') {
		const id = crypto.randomUUID()
		await db.insert(deviceDebugLogs).values({
			id,
			userId,
			userLabel: 'Debug Log Tester',
			platform: 'android',
			appVersion: '1.4.0 (28)',
			fromSeq: 1,
			toSeq: 10,
			log,
			createdAt,
		})
		return id
	}

	async function makeManager() {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })
		return { userId, ctx }
	}

	it('refuses a caller who is not an Instance Manager', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()

		await expect(
			createCaller(ctx).deviceDebugLog.listForTracker({ userId, ...lastHours(6) }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('returns the uploads inside the window, newest first', async () => {
		const { userId, ctx } = await makeManager()
		await seedUpload(userId, new Date(Date.now() - 30 * 60_000), 'récent')
		await seedUpload(userId, new Date(Date.now() - 3 * 3_600_000), 'plus ancien')
		await seedUpload(userId, new Date(Date.now() - 9 * 3_600_000), 'hors fenêtre')

		const result = await createCaller(ctx).deviceDebugLog.listForTracker({
			userId,
			...lastHours(6),
		})

		expect(result.rows.map((row) => row.log)).toEqual(['récent', 'plus ancien'])
	})

	// The distinction the ticket insists on: these two call for opposite conclusions.
	describe('telling the two absences apart', () => {
		it('reports "never reported" for a Tracker with no upload at all', async () => {
			const { userId, ctx } = await makeManager()

			const result = await createCaller(ctx).deviceDebugLog.listForTracker({
				userId,
				...lastHours(6),
			})

			expect(result.rows).toHaveLength(0)
			expect(result.hasAnyEver).toBe(false)
		})

		it('reports "has reported, just not here" when uploads exist outside the window', async () => {
			const { userId, ctx } = await makeManager()
			await seedUpload(userId, new Date(Date.now() - 20 * 3_600_000))

			const result = await createCaller(ctx).deviceDebugLog.listForTracker({
				userId,
				...lastHours(6),
			})

			expect(result.rows).toHaveLength(0)
			expect(result.hasAnyEver).toBe(true)
		})
	})

	// The window had no upper bound: every read ended at *now*, so a past slot was
	// unreachable. This is the property that was impossible before.
	it('excludes an upload newer than the upper bound', async () => {
		const { userId, ctx } = await makeManager()
		await seedUpload(userId, new Date(Date.now() - 3 * 3_600_000), 'dans l’intervalle')
		await seedUpload(userId, new Date(), 'trop récent')

		const result = await createCaller(ctx).deviceDebugLog.listForTracker({
			userId,
			from: new Date(Date.now() - 5 * 3_600_000),
			to: new Date(Date.now() - 2 * 3_600_000),
		})

		expect(result.rows.map((row) => row.log)).toEqual(['dans l’intervalle'])
		// …and the newer upload is exactly what `hasAnyEver` is for: it still says
		// "this Tracker has reported, just not here".
		expect(result.hasAnyEver).toBe(true)
	})

	it('refuses an inverted interval', async () => {
		const { userId, ctx } = await makeManager()

		await expect(
			createCaller(ctx).deviceDebugLog.listForTracker({
				userId,
				from: new Date(),
				to: new Date(Date.now() - 3_600_000),
			}),
		).rejects.toThrow()
	})

	describe('the audit entry', () => {
		it('records one consultation on open, under its own action code', async () => {
			const { userId, ctx } = await makeManager()
			await seedUpload(userId, new Date())

			await createCaller(ctx).deviceDebugLog.listForTracker({ userId, ...lastHours(6) })

			const entries = await db
				.select()
				.from(instanceAuditLog)
				.where(eq(instanceAuditLog.actorUserId, userId))
			const viewed = entries.filter((entry) => entry.action === 'tracker.debugLog.viewed')
			expect(viewed).toHaveLength(1)
			// Its own code — an auditor must be able to tell it from a raw-frames read.
			expect(viewed[0]?.action).not.toBe('tracker.rawFrames.viewed')
			// Naming the person consulted and the window is the point of the entry.
			expect(viewed[0]?.targetId).toBe(userId)
			// The registry must carry the period consulted, not a duration.
			expect(viewed[0]?.description).toMatch(/\d{4}-\d{2}-\d{2}T.*→.*\d{4}-\d{2}-\d{2}T/)
			expect(viewed[0]?.metadata).toMatchObject({
				from: expect.any(String),
				to: expect.any(String),
			})
		})

		// The sensitive act is opening someone's log, not each step through it — same
		// decision the raw frames made.
		it('does not audit again when paging further', async () => {
			const { userId, ctx } = await makeManager()
			for (let index = 0; index < 3; index += 1) {
				await seedUpload(userId, new Date(Date.now() - index * 60_000))
			}

			const first = await createCaller(ctx).deviceDebugLog.listForTracker({
				userId,
				...lastHours(6),
				limit: 2,
			})
			expect(first.nextCursor).not.toBeNull()
			await createCaller(ctx).deviceDebugLog.listForTracker({
				userId,
				...lastHours(6),
				limit: 2,
				cursor: first.nextCursor,
			})

			const viewed = (
				await db.select().from(instanceAuditLog).where(eq(instanceAuditLog.actorUserId, userId))
			).filter((entry) => entry.action === 'tracker.debugLog.viewed')
			expect(viewed).toHaveLength(1)
		})

		// A user-less Tracker has no uploader: nothing to read, and nothing intrusive to
		// record.
		it('writes nothing for a user-less Tracker', async () => {
			const { userId, ctx } = await makeManager()

			const result = await createCaller(ctx).deviceDebugLog.listForTracker({
				userId: null,
				...lastHours(6),
			})

			expect(result).toMatchObject({ rows: [], hasAnyEver: false })
			const entries = await db
				.select()
				.from(instanceAuditLog)
				.where(eq(instanceAuditLog.actorUserId, userId))
			expect(entries.filter((e) => e.action === 'tracker.debugLog.viewed')).toHaveLength(0)
		})
	})

	// A plain OFFSET would skip or repeat rows as new uploads land mid-read — and uploads
	// land while an operator is reading precisely when something is wrong.
	it('pages without skipping or repeating', async () => {
		const { userId, ctx } = await makeManager()
		for (let index = 0; index < 5; index += 1) {
			await seedUpload(userId, new Date(Date.now() - index * 60_000), `page-${index}`)
		}
		const caller = createCaller(ctx)

		const first = await caller.deviceDebugLog.listForTracker({ userId, ...lastHours(6), limit: 2 })
		const second = await caller.deviceDebugLog.listForTracker({
			userId,
			...lastHours(6),
			limit: 2,
			cursor: first.nextCursor,
		})
		const third = await caller.deviceDebugLog.listForTracker({
			userId,
			...lastHours(6),
			limit: 2,
			cursor: second.nextCursor,
		})

		const seen = [...first.rows, ...second.rows, ...third.rows].map((row) => row.log)
		expect(seen).toEqual(['page-0', 'page-1', 'page-2', 'page-3', 'page-4'])
		expect(new Set(seen).size).toBe(5)
	})
})
