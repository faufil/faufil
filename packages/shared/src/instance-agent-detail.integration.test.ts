// `instanceAgent.get`, the Agent sheet in instance administration.
import {
	and,
	db,
	eq,
	instanceAuditLog,
	instanceManagers,
	logEntries,
	operationMembers,
	pool,
} from '@faufil/db'
import { generateId } from '@faufil/domain'
import { afterAll, describe, expect, it } from 'vitest'

import { logInstanceAuditEvent } from './instance-audit'
import {
	addOrganizationMember,
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function instanceManager() {
	const manager = await signUpAndAuthenticate()
	await db.insert(instanceManagers).values({ userId: manager.userId })
	return manager
}

async function addOperationMember(
	operationId: string,
	userId: string,
	organizationId: string,
	role: 'ADMIN' | 'EDITOR' | 'OBSERVER',
): Promise<void> {
	await db
		.insert(operationMembers)
		.values({ id: generateId(), operationId, userId, organizationId, role })
}

async function viewedLines(managerId: string, agentUserId: string) {
	return db
		.select()
		.from(instanceAuditLog)
		.where(
			and(
				eq(instanceAuditLog.actorUserId, managerId),
				eq(instanceAuditLog.action, 'instanceAgent.viewed'),
				eq(instanceAuditLog.targetId, agentUserId),
			),
		)
}

describe('instanceAgent.get', () => {
	it('shows where the Agent has access, its key and what it did, and audits the opening', async () => {
		const manager = await instanceManager()
		const other = await signUpAndAuthenticate()
		// The manager is Admin of `own` (its creator) and only Editor of `foreign`.
		const own = await createOrganizationAs(manager.ctx)
		const foreign = await createOrganizationAs(other.ctx)
		await addOrganizationMember(own.betterAuthOrganizationId, other.userId, 'ADMIN')
		await addOrganizationMember(foreign.betterAuthOrganizationId, manager.userId, 'EDITOR')
		const ownOperation = await createCaller(manager.ctx).operation.create({
			name: 'Trail des Deux Rives',
			owningOrganizationId: own.id,
			type: 'REAL',
		})
		// In `own`, but the manager is not Admin of this Operation.
		const ownOtherOperation = await createCaller(other.ctx).operation.create({
			name: 'Ravitaillement',
			owningOrganizationId: own.id,
			type: 'REAL',
		})
		const foreignOperation = await createCaller(other.ctx).operation.create({
			name: 'Exercice plan blanc',
			owningOrganizationId: foreign.id,
			type: 'TRAINING',
		})

		const created = await createCaller(manager.ctx).instanceAgent.create({ name: 'Agent debug' })
		const agentId = created.userId
		await addOrganizationMember(own.betterAuthOrganizationId, agentId, 'EDITOR')
		await addOrganizationMember(foreign.betterAuthOrganizationId, agentId, 'MEMBER')
		await addOperationMember(ownOperation.id, agentId, own.id, 'EDITOR')
		await addOperationMember(ownOtherOperation.id, agentId, own.id, 'OBSERVER')
		await addOperationMember(foreignOperation.id, agentId, foreign.id, 'OBSERVER')

		const start = Date.now() - 60_000
		await db.insert(logEntries).values(
			Array.from({ length: 22 }, (_, index) => ({
				id: generateId(),
				operationId: ownOperation.id,
				authorId: agentId,
				kind: 'system' as const,
				content: `Action ${index}`,
				visibility: 'OPERATION' as const,
				createdAt: new Date(start + index * 1000),
			})),
		)
		await logInstanceAuditEvent({
			actorUserId: agentId,
			origin: 'mcp',
			action: 'agent.call.refused',
			targetType: 'agent',
			targetId: agentId,
			description: 'Appel refusé à un agent : asset.update',
			metadata: { path: 'asset.update' },
		})

		const sheet = await createCaller(manager.ctx).instanceAgent.get({ userId: agentId })

		expect(sheet).toMatchObject({ userId: agentId, name: 'Agent debug', disabled: false })
		expect(sheet.key?.start && created.key.startsWith(sheet.key.start)).toBe(true)
		expect(sheet.key?.lastFour).toBe(created.key.slice(-4))

		const ownGroup = sheet.organizations.find((org) => org.id === own.id)
		const foreignGroup = sheet.organizations.find((org) => org.id === foreign.id)
		expect(ownGroup).toMatchObject({
			role: 'EDITOR',
			canManage: true,
			operations: [
				{ id: ownOtherOperation.id, role: 'OBSERVER', canManage: false },
				{ id: ownOperation.id, status: 'PREPARING', role: 'EDITOR', canManage: true },
			],
		})
		expect(foreignGroup).toMatchObject({
			role: 'MEMBER',
			canManage: false,
			operations: [{ id: foreignOperation.id, role: 'OBSERVER', canManage: false }],
		})

		expect(sheet.recentLogEntries).toHaveLength(20)
		expect(sheet.recentLogEntries[0]).toMatchObject({
			content: 'Action 21',
			operationId: ownOperation.id,
			operationName: 'Trail des Deux Rives',
		})
		expect(sheet.refusedCalls).toEqual([expect.objectContaining({ path: 'asset.update' })])

		const lines = await viewedLines(manager.userId, agentId)
		expect(lines).toHaveLength(1)
		expect(lines[0]?.targetType).toBe('agent')
	})

	it('refuses a person who is not Instance Manager, and writes nothing', async () => {
		const manager = await instanceManager()
		const created = await createCaller(manager.ctx).instanceAgent.create({ name: 'Agent' })
		const outsider = await signUpAndAuthenticate()

		await expect(
			createCaller(outsider.ctx).instanceAgent.get({ userId: created.userId }),
		).rejects.toMatchObject({ code: 'FORBIDDEN' })
		expect(await viewedLines(outsider.userId, created.userId)).toHaveLength(0)
	})

	it('does not open a person who is not an Agent', async () => {
		const manager = await instanceManager()
		const person = await signUpAndAuthenticate()

		await expect(
			createCaller(manager.ctx).instanceAgent.get({ userId: person.userId }),
		).rejects.toMatchObject({ code: 'NOT_FOUND' })
		expect(await viewedLines(manager.userId, person.userId)).toHaveLength(0)
	})

	it('shows no key once the Agent is disabled', async () => {
		const manager = await instanceManager()
		const created = await createCaller(manager.ctx).instanceAgent.create({ name: 'Agent' })
		await createCaller(manager.ctx).instanceAgent.disable({ agentUserId: created.userId })

		const sheet = await createCaller(manager.ctx).instanceAgent.get({ userId: created.userId })
		expect(sheet).toMatchObject({ disabled: true, key: null })
	})
})
