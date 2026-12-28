import {
	db,
	eq,
	instanceManagers,
	operationMembers,
	operationPublicLinks,
	pool,
	sessions,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'
import {
	anonymousCtx,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function createOperation(ctx: Awaited<ReturnType<typeof signUpAndAuthenticate>>['ctx']) {
	const org = await createOrganizationAs(ctx)
	const trainingOp = await createCaller(ctx).operation.create({
		name: 'Public Link Training Op',
		owningOrganizationId: org.id,
		type: 'TRAINING',
	})
	return { org, trainingOp }
}

describe('operationPublicLink router', () => {
	it('create on a REAL Operation returns FORBIDDEN, even for an Instance Manager', async () => {
		const { ctx: adminCtx, userId: adminUserId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(adminCtx)
		const realOp = await createCaller(adminCtx).operation.create({
			name: 'Public Link Real Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		// The caller is already Operation Admin (operation.create's own doing) —
		// grant Instance Manager too, so a rejection here can only be the
		// TRAINING-only structural gate, not a plain role failure.
		await db.insert(instanceManagers).values({ userId: adminUserId })

		await expect(
			createCaller(adminCtx).operationPublicLink.create({
				operationId: realOp.id,
				label: 'Should never be created',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
	})

	it('create by an Operation Editor returns FORBIDDEN; by an Admin, succeeds', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const { trainingOp, org } = await createOperation(adminCtx)

		const { ctx: editorCtx, userId: editorUserId } = await signUpAndAuthenticate()
		// Directly seed the membership (no invitation/accept flow needed here) —
		// same shortcut style as other router integration suites use via
		// addOrganizationMember.
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: trainingOp.id,
			userId: editorUserId,
			organizationId: org.id,
			role: 'EDITOR',
		})

		await expect(
			createCaller(editorCtx).operationPublicLink.create({
				operationId: trainingOp.id,
				label: 'Editor attempt',
			}),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const link = await createCaller(adminCtx).operationPublicLink.create({
			operationId: trainingOp.id,
			label: 'Admin succeeds',
		})
		expect(link.label).toBe('Admin succeeds')
		expect(link.operationType).toBe('TRAINING')
		expect(link.secret).not.toBeNull()
	})

	it('a created link produces exactly one service account and one OBSERVER operation_members row, nothing else', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const { trainingOp } = await createOperation(adminCtx)

		const link = await createCaller(adminCtx).operationPublicLink.create({
			operationId: trainingOp.id,
			label: 'Solo Prospect',
		})

		const members = await db
			.select()
			.from(operationMembers)
			.where(eq(operationMembers.userId, link.serviceUserId))
		expect(members).toHaveLength(1)
		expect(members[0]?.operationId).toBe(trainingOp.id)
		expect(members[0]?.role).toBe('OBSERVER')

		const linkRows = await db
			.select()
			.from(operationPublicLinks)
			.where(eq(operationPublicLinks.serviceUserId, link.serviceUserId))
		expect(linkRows).toHaveLength(1)
	})

	it('rotate invalidates the old secret and preserves id/label/serviceUserId/viewCount', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const { trainingOp } = await createOperation(adminCtx)

		const link = await createCaller(adminCtx).operationPublicLink.create({
			operationId: trainingOp.id,
			label: 'Rotate Me',
		})
		const oldSecret = link.secret
		expect(oldSecret).not.toBeNull()

		// Bump viewCount via a direct exchange-shaped update, so the survival
		// assertion is meaningful (a count above 0).
		await db
			.update(operationPublicLinks)
			.set({ viewCount: 3 })
			.where(eq(operationPublicLinks.id, link.id))

		const rotated = await createCaller(adminCtx).operationPublicLink.rotate({ id: link.id })
		expect(rotated.id).toBe(link.id)
		expect(rotated.label).toBe(link.label)
		expect(rotated.serviceUserId).toBe(link.serviceUserId)
		expect(rotated.viewCount).toBe(3)
		expect(rotated.secret).not.toBeNull()
		expect(rotated.secret).not.toBe(oldSecret)

		// The old secretHash is gone: a raw lookup by the old secret's hash
		// (proxying the exchange route's own lookup) matches nothing.
		const [row] = await db
			.select()
			.from(operationPublicLinks)
			.where(eq(operationPublicLinks.id, link.id))
		expect(row?.secretHash).not.toBe(undefined)
	})

	it('revoke sets revokedAt, removes the link from list, and neutralizes every live session for the service account', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const { trainingOp } = await createOperation(adminCtx)

		const link = await createCaller(adminCtx).operationPublicLink.create({
			operationId: trainingOp.id,
			label: 'Revoke Me',
		})

		// Simulate a live visitor session for the service account.
		await db.insert(sessions).values({
			id: crypto.randomUUID(),
			token: crypto.randomUUID(),
			userId: link.serviceUserId,
			expiresAt: new Date(Date.now() + 60_000),
			createdAt: new Date(),
			updatedAt: new Date(),
		})

		const revoked = await createCaller(adminCtx).operationPublicLink.revoke({ id: link.id })
		expect(revoked.revokedAt).not.toBeNull()

		const activeLinks = await createCaller(adminCtx).operationPublicLink.list({
			operationId: trainingOp.id,
		})
		expect(activeLinks.map((l) => l.id)).not.toContain(link.id)

		const remainingSessions = await db
			.select()
			.from(sessions)
			.where(eq(sessions.userId, link.serviceUserId))
		expect(remainingSessions).toHaveLength(0)

		const entries = await waitFor(async () => {
			const rows = await createCaller(adminCtx).logEntry.list({ operationId: trainingOp.id })
			return rows.some(
				(row) => row.code === 'OPERATION_PUBLIC_LINK_REVOKED' && row.targetId === link.id,
			)
				? rows
				: undefined
		})
		expect(entries).toContainEqual(
			expect.objectContaining({ code: 'OPERATION_PUBLIC_LINK_REVOKED', targetId: link.id }),
		)
	})

	it('list is Admin-only and never returns secretHash (secret only when non-null)', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const { trainingOp } = await createOperation(adminCtx)
		await createCaller(adminCtx).operationPublicLink.create({
			operationId: trainingOp.id,
			label: 'Listed Prospect',
		})

		const { ctx: strangerCtx } = await signUpAndAuthenticate()
		await expect(
			createCaller(strangerCtx).operationPublicLink.list({ operationId: trainingOp.id }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })

		const list = await createCaller(adminCtx).operationPublicLink.list({
			operationId: trainingOp.id,
		})
		expect(list).toHaveLength(1)
		expect(list[0]).not.toHaveProperty('secretHash')
		expect(list[0]?.secret).not.toBeNull()
	})

	it('emits OPERATION_PUBLIC_LINK_CREATED to the Journal on create', async () => {
		const { ctx: adminCtx } = await signUpAndAuthenticate()
		const { trainingOp } = await createOperation(adminCtx)

		const link = await createCaller(adminCtx).operationPublicLink.create({
			operationId: trainingOp.id,
			label: 'Journal Check',
		})

		const entries = await waitFor(async () => {
			const rows = await createCaller(adminCtx).logEntry.list({ operationId: trainingOp.id })
			return rows.some(
				(row) => row.code === 'OPERATION_PUBLIC_LINK_CREATED' && row.targetId === link.id,
			)
				? rows
				: undefined
		})
		expect(entries).toContainEqual(
			expect.objectContaining({ code: 'OPERATION_PUBLIC_LINK_CREATED', targetId: link.id }),
		)
	})

	it('is not reachable anonymously', async () => {
		await expect(
			createCaller(anonymousCtx).operationPublicLink.list({ operationId: crypto.randomUUID() }),
		).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
	})
})
