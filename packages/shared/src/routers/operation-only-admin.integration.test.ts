import { agents, and, db, eq, operationMembers, pool } from '@faufil/db'
import type { OperationRole } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { afterAll, describe, expect, it } from 'vitest'

import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from '../testing/router-harness'
import { trpcErrorFormatter } from '../trpc-error-formatter'

afterAll(async () => {
	await pool.end()
})

// The HTTP error's `data` (the formatter only runs on the wire).
function wireData(error: unknown) {
	expect(error).toBeInstanceOf(TRPCError)
	const shape = { message: '', code: -32009, data: { code: 'CONFLICT', httpStatus: 409 } }
	// biome-ignore lint/suspicious/noExplicitAny: the formatter's full option bag isn't needed here
	return (trpcErrorFormatter({ shape, error } as any) as { data: Record<string, unknown> }).data
}

async function operationWithAdmin() {
	const { userId, ctx } = await signUpAndAuthenticate()
	const org = await createOrganizationAs(ctx)
	const operation = await createCaller(ctx).operation.create({
		name: 'Only Admin Op',
		owningOrganizationId: org.id,
		type: 'REAL',
	})
	return { adminId: userId, adminCtx: ctx, org, operationId: operation.id }
}

async function addMember(operationId: string, organizationId: string, role: OperationRole) {
	const member = await signUpAndAuthenticate()
	await db.insert(operationMembers).values({
		id: crypto.randomUUID(),
		operationId,
		userId: member.userId,
		organizationId,
		role,
	})
	return member
}

async function roleOf(operationId: string, userId: string) {
	const [row] = await db
		.select({ role: operationMembers.role })
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	return row?.role ?? null
}

async function humanAdminCount(operationId: string) {
	const rows = await db
		.select({ userId: operationMembers.userId, agentUserId: agents.userId })
		.from(operationMembers)
		.leftJoin(agents, eq(agents.userId, operationMembers.userId))
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.role, 'ADMIN')))
	return rows.filter((row) => row.agentUserId === null).length
}

describe('an Operation keeps a human Admin', () => {
	it('refuses to demote the only Admin, with a code the app reads', async () => {
		const { adminId, adminCtx, operationId } = await operationWithAdmin()

		const error = await createCaller(adminCtx)
			.operationMember.updateRole({ operationId, userId: adminId, role: 'EDITOR' })
			.catch((e: unknown) => e)

		expect((error as TRPCError).code).toBe('CONFLICT')
		expect(wireData(error).onlyAdmin).toEqual({ scope: 'operation' })
		expect(await roleOf(operationId, adminId)).toBe('ADMIN')
	})

	it('refuses to remove the only Admin', async () => {
		const { adminId, adminCtx, org, operationId } = await operationWithAdmin()
		await addMember(operationId, org.id, 'MEMBER')

		await expect(
			createCaller(adminCtx).operationMember.remove({ operationId, userId: adminId }),
		).rejects.toMatchObject({ code: 'CONFLICT' })
		expect(await roleOf(operationId, adminId)).toBe('ADMIN')
	})

	it('refuses a self-promotion that would leave no Admin', async () => {
		const { adminId, adminCtx, org, operationId } = await operationWithAdmin()

		await expect(
			createCaller(adminCtx).operationMember.selfPromote({
				operationId,
				organizationId: org.id,
				role: 'EDITOR',
			}),
		).rejects.toMatchObject({ code: 'CONFLICT' })
		expect(await roleOf(operationId, adminId)).toBe('ADMIN')
	})

	it('does not count an Agent Admin', async () => {
		const { adminId, adminCtx, org, operationId } = await operationWithAdmin()
		const agent = await addMember(operationId, org.id, 'ADMIN')
		await db.insert(agents).values({ userId: agent.userId })

		await expect(
			createCaller(adminCtx).operationMember.updateRole({
				operationId,
				userId: adminId,
				role: 'MEMBER',
			}),
		).rejects.toMatchObject({ code: 'CONFLICT' })

		// The Agent itself can still be demoted.
		await createCaller(adminCtx).operationMember.updateRole({
			operationId,
			userId: agent.userId,
			role: 'MEMBER',
		})
		expect(await roleOf(operationId, agent.userId)).toBe('MEMBER')
	})

	it('lets one of two Admins change role', async () => {
		const { adminId, adminCtx, org, operationId } = await operationWithAdmin()
		await addMember(operationId, org.id, 'ADMIN')

		await createCaller(adminCtx).operationMember.updateRole({
			operationId,
			userId: adminId,
			role: 'EDITOR',
		})
		expect(await roleOf(operationId, adminId)).toBe('EDITOR')
	})

	it('two Admins demoting themselves at once leave one Admin', async () => {
		const { adminId, adminCtx, org, operationId } = await operationWithAdmin()
		const other = await addMember(operationId, org.id, 'ADMIN')

		const results = await Promise.allSettled([
			createCaller(adminCtx).operationMember.updateRole({
				operationId,
				userId: adminId,
				role: 'EDITOR',
			}),
			createCaller(other.ctx).operationMember.updateRole({
				operationId,
				userId: other.userId,
				role: 'EDITOR',
			}),
		])

		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
		expect(await humanAdminCount(operationId)).toBe(1)
	})

	it('two Admins removing each other at once leave one Admin', async () => {
		const { adminId, adminCtx, org, operationId } = await operationWithAdmin()
		const other = await addMember(operationId, org.id, 'ADMIN')

		const results = await Promise.allSettled([
			createCaller(adminCtx).operationMember.remove({ operationId, userId: other.userId }),
			createCaller(other.ctx).operationMember.remove({ operationId, userId: adminId }),
		])

		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
		expect(await humanAdminCount(operationId)).toBe(1)
	})
})

describe('the Organization says why it refuses', () => {
	it('demoting the only Admin carries the organization scope', async () => {
		const { userId, ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const member = await signUpAndAuthenticate()
		await addOrganizationMember(org.betterAuthOrganizationId, member.userId, 'MEMBER')

		const error = await createCaller(ctx)
			.organizationMember.updateRole({ organizationId: org.id, userId, role: 'EDITOR' })
			.catch((e: unknown) => e)

		expect(wireData(error).onlyAdmin).toEqual({ scope: 'organization' })
	})
})
