import { db, eq, feedback, instanceManagers, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { anonymousCtx, createCaller, signUpAndAuthenticate } from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function rowById(id: string) {
	const [row] = await db.select().from(feedback).where(eq(feedback.id, id))
	return row
}

// FEEDBACK_NOTIFY_EMAIL / FEEDBACK_WEBHOOK_URL are unset in the test env, so the
// resolved notifier is the no-op — `submit` never reaches a live SMTP/webhook here.
describe('feedback router — submit', () => {
	it('persists a submission owned by the caller, defaulting status to new', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()

		const { id } = await createCaller(ctx).feedback.submit({
			kind: 'bug',
			body: 'The map flickers when I pan quickly.',
			app: 'field',
			platform: 'android',
			appVersion: 'abc1234',
			osVersion: '14',
			deviceModel: 'Pixel 9a',
			deviceId: 'android-id-abc',
			route: '/map',
			locale: 'fr',
			diagnosticLog: '[10:00] ERROR: boom',
		})

		const row = await rowById(id)
		expect(row).toBeDefined()
		expect(row?.kind).toBe('bug')
		expect(row?.status).toBe('new')
		expect(row?.githubIssueNumber).toBeNull()
		expect(row?.submitterUserId).toBe(userId)
		expect(row?.submitterLabel).toBe('Router Test User')
		expect(row?.app).toBe('field')
		expect(row?.appVersion).toBe('abc1234')
		expect(row?.route).toBe('/map')
		expect(row?.diagnosticLog).toContain('boom')
		// The structured device fields round-trip: a clean OS number, a readable
		// model, a stable device id.
		expect(row?.osVersion).toBe('14')
		expect(row?.deviceModel).toBe('Pixel 9a')
		expect(row?.deviceId).toBe('android-id-abc')
		// trackerKind is DERIVED server-side, `user` for a Field report (not client-sent).
		expect(row?.trackerKind).toBe('user')
		// No op/org referenced → labels stay null.
		expect(row?.operationId).toBeNull()
		expect(row?.operationLabel).toBeNull()
		expect(row?.organizationId).toBeNull()
	})

	it('accepts an iOS Field submission as a first-class platform, deriving trackerKind=user', async () => {
		const { ctx } = await signUpAndAuthenticate()

		const { id } = await createCaller(ctx).feedback.submit({
			kind: 'bug',
			body: 'Notch overlaps the status drawer.',
			app: 'field',
			platform: 'ios',
			appVersion: 'ios-build-1',
			osVersion: '17.5',
			deviceModel: 'iPhone 15',
			deviceId: 'idfv-xyz',
			locale: 'fr',
		})

		const row = await rowById(id)
		expect(row?.platform).toBe('ios')
		expect(row?.osVersion).toBe('17.5')
		expect(row?.deviceModel).toBe('iPhone 15')
		expect(row?.trackerKind).toBe('user')
	})

	it('derives trackerKind=null for a PC (web) submission and keeps the raw userAgent', async () => {
		const { ctx } = await signUpAndAuthenticate()

		const { id } = await createCaller(ctx).feedback.submit({
			kind: 'idea',
			body: 'Add a keyboard shortcut for search.',
			app: 'command',
			platform: 'web',
			appVersion: 'deadbeef',
			osVersion: '15.5',
			deviceModel: null,
			deviceId: 'web-uuid-1',
			userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
			locale: 'en',
		})

		const row = await rowById(id)
		// A PC report has no position-source tracker today → null (best-effort).
		expect(row?.trackerKind).toBeNull()
		expect(row?.deviceModel).toBeNull()
		expect(row?.deviceId).toBe('web-uuid-1')
		expect(row?.userAgent).toContain('Mac OS X')
	})

	it('never trusts a client-sent trackerKind — it is stripped and re-derived server-side', async () => {
		const { ctx } = await signUpAndAuthenticate()

		// A malicious client tries to masquerade its report as a `meshtastic` tracker. The
		// input schema has no `trackerKind` field, so it is stripped; the server derives it
		// from `app` regardless.
		const { id } = await createCaller(ctx).feedback.submit({
			kind: 'other',
			body: 'Spoofed tracker kind.',
			app: 'field',
			platform: 'android',
			appVersion: 'abc1234',
			locale: 'fr',
			trackerKind: 'meshtastic',
		} as Parameters<ReturnType<typeof createCaller>['feedback']['submit']>[0])

		const row = await rowById(id)
		expect(row?.trackerKind).toBe('user')
	})

	it('resolves the Operation/Organization labels server-side and denormalizes them', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createCaller(ctx).organization.create({
			name: 'Feedback Test Org',
			tag: `FT-${crypto.randomUUID()}`,
		})
		const operation = await createCaller(ctx).operation.create({
			name: 'Feedback Test Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})

		const { id } = await createCaller(ctx).feedback.submit({
			kind: 'idea',
			body: 'Add a search bar to the map.',
			app: 'command',
			platform: 'web',
			appVersion: 'deadbeef',
			locale: 'en',
			operationId: operation.id,
			organizationId: org.id,
		})

		const row = await rowById(id)
		expect(row?.operationId).toBe(operation.id)
		expect(row?.operationLabel).toBe('Feedback Test Op')
		expect(row?.organizationId).toBe(org.id)
		expect(row?.organizationLabel).toBe('Feedback Test Org')
	})

	it('leaves the label null for a referenced id that does not resolve (best-effort)', async () => {
		const { ctx } = await signUpAndAuthenticate()

		const { id } = await createCaller(ctx).feedback.submit({
			kind: 'other',
			body: 'Stray context id.',
			app: 'field',
			platform: 'android',
			appVersion: 'abc1234',
			locale: 'fr',
			operationId: crypto.randomUUID(),
		})

		const row = await rowById(id)
		expect(row?.operationId).toBeDefined()
		expect(row?.operationLabel).toBeNull()
	})

	it('rejects an unauthenticated caller', async () => {
		await expect(
			createCaller(anonymousCtx).feedback.submit({
				kind: 'bug',
				body: 'anon',
				app: 'field',
				platform: 'android',
				appVersion: 'abc1234',
				locale: 'fr',
			}),
		).rejects.toThrow()
	})
})

describe('feedback triage console (Instance Manager read/manage)', () => {
	async function makeInstanceManager() {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })
		return ctx
	}
	async function seedFeedback(over: Partial<typeof feedback.$inferInsert> = {}) {
		const id = crypto.randomUUID()
		await db.insert(feedback).values({
			id,
			kind: 'bug',
			body: 'It broke',
			status: 'new',
			app: 'command',
			platform: 'web',
			appVersion: 'abc1234',
			locale: 'fr',
			submitterUserId: crypto.randomUUID(),
			submitterLabel: 'Tester',
			...over,
		})
		return id
	}

	it('the read/manage procedures reject a non-Instance-Manager (FORBIDDEN)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const id = await seedFeedback()
		const caller = createCaller(ctx)
		await expect(caller.feedback.list({})).rejects.toThrow(/FORBIDDEN/)
		await expect(caller.feedback.get({ id })).rejects.toThrow(/FORBIDDEN/)
		await expect(caller.feedback.setStatus({ id, status: 'archived' })).rejects.toThrow(/FORBIDDEN/)
		await expect(
			caller.feedback.setGithubIssueNumber({ id, githubIssueNumber: 42 }),
		).rejects.toThrow(/FORBIDDEN/)
	})

	it('lists newest-first and filters by kind and app', async () => {
		const ctx = await makeInstanceManager()
		const caller = createCaller(ctx)
		const bugId = await seedFeedback({ kind: 'bug', app: 'command' })
		await new Promise((r) => setTimeout(r, 25))
		const ideaId = await seedFeedback({ kind: 'idea', app: 'field', platform: 'android' })

		const ids = (await caller.feedback.list({})).map((f) => f.id)
		expect(ids).toEqual(expect.arrayContaining([bugId, ideaId]))
		expect(ids.indexOf(ideaId)).toBeLessThan(ids.indexOf(bugId)) // newest first

		const bugs = await caller.feedback.list({ kind: 'bug' })
		expect(bugs.every((f) => f.kind === 'bug')).toBe(true)
		expect(bugs.map((f) => f.id)).toContain(bugId)
		expect(bugs.map((f) => f.id)).not.toContain(ideaId)

		const field = await caller.feedback.list({ app: 'field' })
		expect(field.every((f) => f.app === 'field')).toBe(true)
		expect(field.map((f) => f.id)).toContain(ideaId)
	})

	it('get returns the full detail incl. the diagnostic log', async () => {
		const ctx = await makeInstanceManager()
		const id = await seedFeedback({ body: 'Detailed report', diagnosticLog: 'line 1\nline 2' })
		const row = await createCaller(ctx).feedback.get({ id })
		expect(row).toMatchObject({ id, body: 'Detailed report', diagnosticLog: 'line 1\nline 2' })
	})

	it('setStatus archives; setGithubIssueNumber stamps then clears', async () => {
		const ctx = await makeInstanceManager()
		const caller = createCaller(ctx)
		const id = await seedFeedback({ status: 'new' })

		expect((await caller.feedback.setStatus({ id, status: 'archived' })).status).toBe('archived')
		expect(
			(await caller.feedback.setGithubIssueNumber({ id, githubIssueNumber: 123 }))
				.githubIssueNumber,
		).toBe(123)
		expect(
			(await caller.feedback.setGithubIssueNumber({ id, githubIssueNumber: null }))
				.githubIssueNumber,
		).toBeNull()
	})
})
