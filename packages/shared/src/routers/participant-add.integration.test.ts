import { and, db, eq, logEntries, operationMembers, organizations, pool, users } from '@faufil/db'
import { type OperationRole, TRIAL_PARTICIPANT_LIMIT_MESSAGE, generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from '../testing/router-harness'

afterAll(async () => {
	await pool.end()
})

const ROLES: OperationRole[] = ['ADMIN', 'EDITOR', 'MEMBER', 'OBSERVER', 'ACTEUR']

// An Operation created by an Admin, whose Organization has the given tier.
async function setup(tier: 'TRIAL' | 'FREE' = 'FREE') {
	const { ctx: adminCtx, userId: adminId } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(adminCtx)
	await db.update(organizations).set({ tier }).where(eq(organizations.id, org.id))
	const admin = createCaller(adminCtx)
	const operation = await admin.operation.create({
		name: 'Ajout direct',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	return { adminId, org, admin, operation }
}

type Setup = Awaited<ReturnType<typeof setup>>

// A member of the Operation's Organization, not yet in the Operation.
async function orgMember(org: Setup['org']): Promise<string> {
	const { userId } = await signUpAndAuthenticate()
	await addOrganizationMember(org.betterAuthOrganizationId, userId, 'MEMBER')
	return userId
}

async function editorOf({ org, operation }: Setup) {
	const { ctx, userId } = await signUpAndAuthenticate()
	await addOrganizationMember(org.betterAuthOrganizationId, userId, 'EDITOR')
	await db.insert(operationMembers).values({
		id: generateId(),
		operationId: operation.id,
		userId,
		organizationId: org.id,
		role: 'EDITOR',
	})
	return createCaller(ctx)
}

function journalLine(
	operationId: string,
	code: 'OPERATION_MEMBER_ADDED' | 'OPERATION_MEMBER_REMOVED',
) {
	return waitFor(async () => {
		const [row] = await db
			.select()
			.from(logEntries)
			.where(and(eq(logEntries.operationId, operationId), eq(logEntries.code, code)))
		return row
	})
}

// The role is picked when adding someone directly.
describe('operationMember.addExisting with a role', () => {
	it('adds as Member when no role is given', async () => {
		const s = await setup()
		const userId = await orgMember(s.org)
		const added = await s.admin.operationMember.addExisting({ operationId: s.operation.id, userId })
		expect(added).toMatchObject({ userId, role: 'MEMBER', organizationId: s.org.id })
	})

	it('lets an Admin add with each of the five roles, in the caller’s Organization', async () => {
		const s = await setup()
		for (const role of ROLES) {
			const userId = await orgMember(s.org)
			const added = await s.admin.operationMember.addExisting({
				operationId: s.operation.id,
				userId,
				role,
			})
			expect(added).toMatchObject({ userId, role, organizationId: s.org.id })
		}
	})

	it('refuses Admin to an Éditeur and accepts the four other roles', async () => {
		const s = await setup()
		const editor = await editorOf(s)
		const operationId = s.operation.id
		const refusedId = await orgMember(s.org)
		await expect(
			editor.operationMember.addExisting({ operationId, userId: refusedId, role: 'ADMIN' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		for (const role of ROLES.filter((r) => r !== 'ADMIN')) {
			const userId = await orgMember(s.org)
			const added = await editor.operationMember.addExisting({ operationId, userId, role })
			expect(added.role).toBe(role)
		}
	})

	it('in a trial at 25 participants, adds an Observer and refuses a Member', async () => {
		const s = await setup('TRIAL')
		for (let i = 0; i < 24; i++) {
			const id = generateId()
			await db
				.insert(users)
				.values({ id, name: id, email: `${id}@example.test`, emailVerified: false })
			await db.insert(operationMembers).values({
				id: generateId(),
				operationId: s.operation.id,
				userId: id,
				organizationId: s.org.id,
				role: 'MEMBER',
			})
		}
		const operationId = s.operation.id
		const observerId = await orgMember(s.org)
		await s.admin.operationMember.addExisting({ operationId, userId: observerId, role: 'OBSERVER' })
		const memberId = await orgMember(s.org)
		await expect(
			s.admin.operationMember.addExisting({ operationId, userId: memberId, role: 'MEMBER' }),
		).rejects.toMatchObject({ code: 'FORBIDDEN', message: TRIAL_PARTICIPANT_LIMIT_MESSAGE })
	})

	it('writes a Journal line when adding and when removing', async () => {
		const s = await setup()
		const userId = await orgMember(s.org)
		const operationId = s.operation.id
		await s.admin.operationMember.addExisting({ operationId, userId })
		const added = await journalLine(operationId, 'OPERATION_MEMBER_ADDED')
		expect(added).toMatchObject({ authorId: s.adminId, level: '2', visibility: 'OPERATION' })

		await s.admin.operationMember.remove({ operationId, userId })
		const removed = await journalLine(operationId, 'OPERATION_MEMBER_REMOVED')
		expect(removed).toMatchObject({ authorId: s.adminId, level: '2', visibility: 'OPERATION' })
	})
})

describe('operationJoinLink.create default', () => {
	it('does not bring the joiner into the Organization when attachToOrganization is left out', async () => {
		const s = await setup()
		const link = await s.admin.operationJoinLink.create({
			operationId: s.operation.id,
			role: 'MEMBER',
			organizationId: s.org.id,
		})
		expect(link.attachToOrganization).toBe(false)

		const { ctx: joinerCtx } = await signUpAndAuthenticate()
		const joiner = createCaller(joinerCtx)
		await joiner.operationJoinLink.join({ id: link.id })
		expect((await joiner.organization.list()).map((o) => o.id)).not.toContain(s.org.id)
	})
})
