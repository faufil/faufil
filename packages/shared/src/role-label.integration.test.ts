// The Journal and the instance register name a role as the interface does
// (« Membre »), never by its stored code; `targetLabel` and metadata keep the code.
import { agents, and, db, eq, instanceAuditLog, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { cancelEverythingCreatedBy } from './agent-disable-cleanup'
import {
	createCaller,
	createOrganizationAs,
	signUpAndAuthenticate,
	waitFor,
} from './testing/router-harness'

afterAll(async () => {
	await pool.end()
})

async function journalEntry(
	ctx: Awaited<ReturnType<typeof signUpAndAuthenticate>>['ctx'],
	operationId: string,
	code: string,
	targetId: string,
) {
	return waitFor(async () => {
		const rows = await createCaller(ctx).logEntry.list({ operationId })
		return rows.find((row) => row.code === code && row.targetId === targetId)
	})
}

describe('role names in the Journal and the instance register', () => {
	it('names the role of a join link when it is created, revoked, or revoked with its Agent', async () => {
		const { ctx, userId } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const operation = await createCaller(ctx).operation.create({
			name: 'Role Label Op',
			owningOrganizationId: org.id,
			type: 'REAL',
		})
		const createLink = (role: 'MEMBER' | 'OBSERVER' | 'EDITOR') =>
			createCaller(ctx).operationJoinLink.create({
				operationId: operation.id,
				organizationId: org.id,
				role,
			})

		const member = await createLink('MEMBER')
		expect(
			await journalEntry(ctx, operation.id, 'OPERATION_JOIN_LINK_CREATED', member.id),
		).toMatchObject({ content: 'Lien de jointure créé (rôle Membre).' })

		const observer = await createLink('OBSERVER')
		await createCaller(ctx).operationJoinLink.revoke({ id: observer.id })
		expect(
			await journalEntry(ctx, operation.id, 'OPERATION_JOIN_LINK_REVOKED', observer.id),
		).toMatchObject({
			content: 'Lien de jointure révoqué (rôle Observateur).',
			targetLabel: 'OBSERVER',
		})

		// Disabling an Agent revokes every link it created.
		const editor = await createLink('EDITOR')
		await cancelEverythingCreatedBy(userId, userId)
		expect(
			await journalEntry(ctx, operation.id, 'OPERATION_JOIN_LINK_REVOKED', editor.id),
		).toMatchObject({ content: 'Lien de jointure révoqué (rôle Éditeur).', targetLabel: 'EDITOR' })
	})

	it('names the Organization role when an Agent enters an Organization', async () => {
		const { ctx } = await signUpAndAuthenticate()
		const org = await createOrganizationAs(ctx)
		const { userId: agentUserId } = await signUpAndAuthenticate()
		await db.insert(agents).values({ userId: agentUserId })

		await createCaller(ctx).organizationAgent.add({
			organizationId: org.id,
			agentUserId,
			role: 'ADMIN',
		})

		const [entry] = await db
			.select({ description: instanceAuditLog.description, metadata: instanceAuditLog.metadata })
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.targetId, agentUserId),
					eq(instanceAuditLog.action, 'agent.joinedOrganization'),
				),
			)
		expect(entry?.description).toMatch(/ \(Admin\)$/)
		expect(entry?.metadata).toMatchObject({ role: 'ADMIN' })
	})
})
