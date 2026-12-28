import {
	db,
	eq,
	feedback,
	instanceManagers,
	organizationProvisioningInvites,
	organizations,
	pool,
	positions,
	sessions,
	users,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import type { AttentionSignal } from './instance-attention-signals'
import { listAttentionSignals } from './instance-attention-signals'
import {
	createCaller,
	createOrganizationAs,
	defaultAssetTypeId,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

function find<K extends AttentionSignal['kind']>(
	signals: AttentionSignal[],
	kind: K,
): Extract<AttentionSignal, { kind: K }> | undefined {
	return signals.find(
		(signal): signal is Extract<AttentionSignal, { kind: K }> => signal.kind === kind,
	)
}

async function createActiveOperationWithSilentAssignment(
	ctx: Awaited<ReturnType<typeof signUpAndAuthenticate>>['ctx'],
	organizationId: string,
	userId: string,
	operationName: string,
) {
	const caller = createCaller(ctx)
	const operation = await caller.operation.create({
		name: operationName,
		owningOrganizationId: organizationId,
		type: 'REAL',
	})
	const statuses = await caller.assetStatus.list({ operationId: operation.id })
	const activeStatus = statuses.find((s) => s.code === 'active')
	if (!activeStatus) throw new Error('active status not seeded')
	const asset = await caller.asset.create({
		name: 'Ambulance Signal Test',
		assetTypeId: await defaultAssetTypeId(ctx, operation.id),
		organizationId,
		operationId: operation.id,
		statusId: activeStatus.id,
	})
	await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
	await caller.operation.update({ id: operation.id, status: 'ACTIVE' })
	return { operation, asset }
}

describe('listAttentionSignals ("À traiter" encart)', () => {
	it('rejects a non-Instance-Manager (FORBIDDEN)', async () => {
		const { ctx } = await signUpAndAuthenticate()
		await expect(createCaller(ctx).instanceAdmin.listAttentionSignals()).rejects.toThrow(
			/FORBIDDEN/,
		)
	})

	describe('silentTrackers', () => {
		it('counts a Tracker with an active Assignment and no frame on an ACTIVE Operation, grouped by Operation name', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const operationName = `Silent Op ${crypto.randomUUID()}`
			await createActiveOperationWithSilentAssignment(ctx, org.id, userId, operationName)

			const signals = await listAttentionSignals()
			const signal = find(signals, 'silentTrackers')
			expect(signal).toBeDefined()
			expect(signal?.operations).toEqual(
				expect.arrayContaining([expect.objectContaining({ operationName, count: 1 })]),
			)
			expect(signal?.count).toBeGreaterThanOrEqual(1)
		})

		it('does not count a silent Tracker on a PREPARING Operation', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const operationName = `Preparing Op ${crypto.randomUUID()}`
			const caller = createCaller(ctx)
			const operation = await caller.operation.create({
				name: operationName,
				owningOrganizationId: org.id,
				type: 'REAL',
			})
			const statuses = await caller.assetStatus.list({ operationId: operation.id })
			const activeStatus = statuses.find((s) => s.code === 'active')
			if (!activeStatus) throw new Error('active status not seeded')
			const asset = await caller.asset.create({
				name: 'Ambulance Preparing',
				assetTypeId: await defaultAssetTypeId(ctx, operation.id),
				organizationId: org.id,
				operationId: operation.id,
				statusId: activeStatus.id,
			})
			await caller.assignment.assign({ operationId: operation.id, userId, assetId: asset.id })
			// Deliberately left PREPARING.

			const signals = await listAttentionSignals()
			const signal = find(signals, 'silentTrackers')
			expect(signal?.operations ?? []).not.toEqual(
				expect.arrayContaining([expect.objectContaining({ operationName })]),
			)
		})

		it('does not count a silent Tracker on a CLOSED Operation', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const operationName = `Closed Op ${crypto.randomUUID()}`
			const caller = createCaller(ctx)
			const { operation } = await createActiveOperationWithSilentAssignment(
				ctx,
				org.id,
				userId,
				operationName,
			)
			await caller.operation.update({ id: operation.id, status: 'CLOSED' })

			const signals = await listAttentionSignals()
			const signal = find(signals, 'silentTrackers')
			expect(signal?.operations ?? []).not.toEqual(
				expect.arrayContaining([expect.objectContaining({ operationName })]),
			)
		})

		it('disappears for that Operation once its Tracker reports a fresh frame', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			const operationName = `Recovers Op ${crypto.randomUUID()}`
			const { operation, asset } = await createActiveOperationWithSilentAssignment(
				ctx,
				org.id,
				userId,
				operationName,
			)

			const before = await listAttentionSignals()
			expect(find(before, 'silentTrackers')?.operations ?? []).toEqual(
				expect.arrayContaining([expect.objectContaining({ operationName })]),
			)

			await db.insert(positions).values({
				id: crypto.randomUUID(),
				operationId: operation.id,
				userId,
				assetId: asset.id,
				lat: 48.85,
				lon: 2.35,
				accuracy: 10,
				capturedAt: new Date(),
				receivedAt: new Date(),
			})

			const after = await listAttentionSignals()
			expect(find(after, 'silentTrackers')?.operations ?? []).not.toEqual(
				expect.arrayContaining([expect.objectContaining({ operationName })]),
			)
		})
	})

	describe('expiredOrgInvites', () => {
		it('counts an invite expired within the last 30 days, never used nor revoked, and pre-fills from the most recent one', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			await createOrganizationAs(ctx)
			const email = `expired-${crypto.randomUUID()}@example.test`
			// The shared dev/test database is never reset (this suite's own
			// convention, see instance-stats.integration.test.ts), so other expired
			// invites can already exist. `mostRecentInvite` picks the single latest
			// `expiresAt` across all of them — the only way to make this one win
			// deterministically is to expire it as close to "now" as the DB's
			// timestamp resolution allows, not at some arbitrary days-ago offset.
			await db.insert(organizationProvisioningInvites).values({
				id: crypto.randomUUID(),
				email,
				tier: 'PAID',
				expiresAt: new Date(Date.now() - 1),
				createdBy: userId,
			})

			const signals = await listAttentionSignals()
			const signal = find(signals, 'expiredOrgInvites')
			expect(signal).toBeDefined()
			expect(signal?.mostRecentInvite).toEqual({ email, tier: 'PAID' })
		})

		it('ignores an invite that expired more than 30 days ago', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			await createOrganizationAs(ctx)
			const email = `too-old-${crypto.randomUUID()}@example.test`
			await db.insert(organizationProvisioningInvites).values({
				id: crypto.randomUUID(),
				email,
				tier: 'FREE',
				expiresAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
				createdBy: userId,
			})

			const signals = await listAttentionSignals()
			expect(find(signals, 'expiredOrgInvites')?.mostRecentInvite.email).not.toBe(email)
		})

		it('ignores an expired invite that was used, and one that was revoked', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			await createOrganizationAs(ctx)
			const usedEmail = `used-${crypto.randomUUID()}@example.test`
			const revokedEmail = `revoked-${crypto.randomUUID()}@example.test`
			await db.insert(organizationProvisioningInvites).values([
				{
					id: crypto.randomUUID(),
					email: usedEmail,
					tier: 'FREE',
					expiresAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
					usedAt: new Date(),
					createdBy: userId,
				},
				{
					id: crypto.randomUUID(),
					email: revokedEmail,
					tier: 'FREE',
					expiresAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
					revokedAt: new Date(),
					createdBy: userId,
				},
			])

			const signals = await listAttentionSignals()
			const signal = find(signals, 'expiredOrgInvites')
			expect(signal?.mostRecentInvite.email).not.toBe(usedEmail)
			expect(signal?.mostRecentInvite.email).not.toBe(revokedEmail)
		})
	})

	describe('untreatedFeedback', () => {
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

		it('counts Feedback at status=new, split out the bug count, and disappears once archived', async () => {
			const before = await listAttentionSignals()
			const baselineCount = find(before, 'untreatedFeedback')?.count ?? 0
			const baselineBugs = find(before, 'untreatedFeedback')?.bugCount ?? 0

			const bugId = await seedFeedback({ kind: 'bug' })
			const ideaId = await seedFeedback({ kind: 'idea' })

			const after = await listAttentionSignals()
			const signal = find(after, 'untreatedFeedback')
			expect(signal?.count).toBe(baselineCount + 2)
			expect(signal?.bugCount).toBe(baselineBugs + 1)

			await db.update(feedback).set({ status: 'archived' }).where(eq(feedback.id, bugId))
			await db.update(feedback).set({ status: 'archived' }).where(eq(feedback.id, ideaId))

			const afterArchive = await listAttentionSignals()
			expect(find(afterArchive, 'untreatedFeedback')?.count ?? 0).toBe(baselineCount)
		})
	})

	describe('orgsWithoutOperation', () => {
		it('counts an Organization with no Operation, created 14+ days ago, with its member count', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			await db
				.update(organizations)
				.set({ createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000) })
				.where(eq(organizations.id, org.id))

			const signals = await listAttentionSignals()
			const signal = find(signals, 'orgsWithoutOperation')
			expect(signal?.organizations).toEqual(
				expect.arrayContaining([expect.objectContaining({ id: org.id, memberCount: 1 })]),
			)
		})

		it('ignores an Organization created less than 14 days ago', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			// createdAt stays "now" — too recent to count.

			const signals = await listAttentionSignals()
			const signal = find(signals, 'orgsWithoutOperation')
			expect(signal?.organizations ?? []).not.toEqual(
				expect.arrayContaining([expect.objectContaining({ id: org.id })]),
			)
		})

		it('disappears once the Organization gets an Operation', async () => {
			const { ctx } = await signUpAndAuthenticate()
			const org = await createOrganizationAs(ctx)
			await db
				.update(organizations)
				.set({ createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000) })
				.where(eq(organizations.id, org.id))

			const before = await listAttentionSignals()
			expect(find(before, 'orgsWithoutOperation')?.organizations ?? []).toEqual(
				expect.arrayContaining([expect.objectContaining({ id: org.id })]),
			)

			await createCaller(ctx).operation.create({
				name: `Rescues Org ${crypto.randomUUID()}`,
				owningOrganizationId: org.id,
				type: 'REAL',
			})

			const after = await listAttentionSignals()
			expect(find(after, 'orgsWithoutOperation')?.organizations ?? []).not.toEqual(
				expect.arrayContaining([expect.objectContaining({ id: org.id })]),
			)
		})
	})

	describe('inactiveUsers', () => {
		it('counts a verified User whose last session is 15+ days old, exposing only a count, and disappears once the session is recent again', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			await createOrganizationAs(ctx)
			await db.update(users).set({ emailVerified: true }).where(eq(users.id, userId))

			// Baseline captured BEFORE backdating this User's session — the delta
			// below is what proves this specific User caused the count to move,
			// not a coincidence of whatever the shared dev/test database already
			// holds (a `before` taken after the mutation would make the very next
			// assertion trivially true regardless of whether the signal works).
			const before = await listAttentionSignals()
			const baseline = find(before, 'inactiveUsers')?.count ?? 0

			await db
				.update(sessions)
				.set({ createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000) })
				.where(eq(sessions.userId, userId))

			const after = await listAttentionSignals()
			const signal = find(after, 'inactiveUsers')
			expect(signal?.count).toBe(baseline + 1)
			// No user identifier or email anywhere on the signal — a plain count only.
			expect(signal ? Object.keys(signal).sort() : []).toEqual(['count', 'kind', 'severity'])

			// Disappears at zero: a fresh session on the same User drops the count
			// straight back to baseline.
			await db.update(sessions).set({ createdAt: new Date() }).where(eq(sessions.userId, userId))
			const afterRecent = await listAttentionSignals()
			expect(find(afterRecent, 'inactiveUsers')?.count ?? 0).toBe(baseline)
		})

		it('does not count a verified User with a recent session', async () => {
			const { userId, ctx } = await signUpAndAuthenticate()
			await createOrganizationAs(ctx)
			await db.update(users).set({ emailVerified: true }).where(eq(users.id, userId))
			// Session stays freshly created by signUpAndAuthenticate.

			const before = await listAttentionSignals()
			const baseline = find(before, 'inactiveUsers')?.count ?? 0
			const after = await listAttentionSignals()
			expect(find(after, 'inactiveUsers')?.count ?? 0).toBe(baseline)
		})
	})

	it('grants access to an Instance Manager', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		await db.insert(instanceManagers).values({ userId })
		await expect(createCaller(ctx).instanceAdmin.listAttentionSignals()).resolves.toBeInstanceOf(
			Array,
		)
	})
})
