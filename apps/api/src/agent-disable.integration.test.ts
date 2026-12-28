// Disabling an Agent cancels the invitations and links it created.
import {
	accounts,
	and,
	auth,
	db,
	eq,
	instanceAuditLog,
	instanceManagers,
	operationInvitations,
	operationJoinLinks,
	operationPublicLinks,
	organizationInvitations,
	pool,
	sessions,
	users,
} from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from './index'

const PASSWORD = 'correct-horse-battery-staple'

afterAll(async () => {
	await pool.end()
})

type Headers = Record<string, string>

async function signUp(): Promise<{ userId: string; cookie: string }> {
	const email = `agent-disable-${crypto.randomUUID()}@example.test`
	const result = await auth.api.signUpEmail({ body: { email, password: PASSWORD, name: 'Human' } })
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ email, password: PASSWORD }),
	})
	const cookie = res.headers
		.getSetCookie()
		.map((value) => value.split(';')[0])
		.join('; ')
	return { userId: result.user.id, cookie }
}

async function mutate<T>(path: string, headers: Headers, input?: unknown) {
	const res = await app.request(`/trpc/${path}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...headers },
		body: JSON.stringify(input ?? {}),
	})
	const body = (await res.json()) as { result?: { data: T } }
	return { status: res.status, data: body.result?.data as T }
}

async function setup() {
	const boss = await signUp()
	await db.insert(instanceManagers).values({ userId: boss.userId })
	const bossHeaders = { cookie: boss.cookie }
	const agent = await mutate<{ userId: string }>('instanceAgent.create', bossHeaders, {
		name: 'Agent nettoyage',
	})
	expect(agent.status).toBe(200)

	const admin = await signUp()
	const organization = await mutate<{ id: string }>(
		'organization.create',
		{ cookie: admin.cookie },
		{ name: `Org ${crypto.randomUUID()}`, tag: crypto.randomUUID().slice(0, 8) },
	)
	const operation = await mutate<{ id: string }>(
		'operation.create',
		{ cookie: admin.cookie },
		{ owningOrganizationId: organization.data.id, name: 'Sortie', type: 'TRAINING' },
	)
	expect(operation.status).toBe(200)
	return {
		bossHeaders,
		agentId: agent.data.userId,
		humanId: admin.userId,
		organizationId: organization.data.id,
		operationId: operation.data.id,
	}
}

const inOneDay = () => new Date(Date.now() + 24 * 60 * 60 * 1000)

describe('Disabling an Agent cancels what it created', () => {
	it('cancels its invitations and links, and only its own', async () => {
		const ctx = await setup()
		const suffix = crypto.randomUUID()
		const orgInvitation = (invitedBy: string, status: 'PENDING' | 'ACCEPTED' = 'PENDING') => ({
			id: crypto.randomUUID(),
			organizationId: ctx.organizationId,
			email: `invitee-${crypto.randomUUID()}@example.test`,
			role: 'MEMBER' as const,
			status,
			expiresAt: inOneDay(),
			invitedBy,
		})
		const opInvitation = (invitedBy: string) => ({
			id: crypto.randomUUID(),
			operationId: ctx.operationId,
			email: `invitee-${crypto.randomUUID()}@example.test`,
			role: 'MEMBER' as const,
			expiresAt: inOneDay(),
			invitedBy,
		})
		const joinLink = (createdBy: string) => ({
			id: crypto.randomUUID(),
			operationId: ctx.operationId,
			organizationId: ctx.organizationId,
			role: 'MEMBER' as const,
			createdBy,
		})
		const publicLink = async (createdBy: string) => {
			const service = await signUp()
			return {
				id: crypto.randomUUID(),
				operationId: ctx.operationId,
				label: `Prospect ${suffix}`,
				secretHash: crypto.randomUUID(),
				serviceUserId: service.userId,
				operationType: 'TRAINING' as const,
				createdBy,
			}
		}

		const [agentOrgPending, agentOrgAccepted, humanOrg] = [
			orgInvitation(ctx.agentId),
			orgInvitation(ctx.agentId, 'ACCEPTED'),
			orgInvitation(ctx.humanId),
		]
		await db.insert(organizationInvitations).values([agentOrgPending, agentOrgAccepted, humanOrg])
		const [agentOp, humanOp] = [opInvitation(ctx.agentId), opInvitation(ctx.humanId)]
		await db.insert(operationInvitations).values([agentOp, humanOp])
		const [agentJoin, humanJoin] = [joinLink(ctx.agentId), joinLink(ctx.humanId)]
		await db.insert(operationJoinLinks).values([agentJoin, humanJoin])
		const [agentPublic, humanPublic] = [
			await publicLink(ctx.agentId),
			await publicLink(ctx.humanId),
		]
		await db.insert(operationPublicLinks).values([agentPublic, humanPublic])

		const disabled = await mutate('instanceAgent.disable', ctx.bossHeaders, {
			agentUserId: ctx.agentId,
		})
		expect(disabled.status).toBe(200)

		const orgStatus = async (id: string) =>
			(
				await db
					.select({ status: organizationInvitations.status })
					.from(organizationInvitations)
					.where(eq(organizationInvitations.id, id))
			)[0]?.status
		const opStatus = async (id: string) =>
			(
				await db
					.select({ status: operationInvitations.status })
					.from(operationInvitations)
					.where(eq(operationInvitations.id, id))
			)[0]?.status
		const joinRevoked = async (id: string) =>
			(
				await db
					.select({ at: operationJoinLinks.revokedAt })
					.from(operationJoinLinks)
					.where(eq(operationJoinLinks.id, id))
			)[0]?.at
		const publicRevoked = async (id: string) =>
			(
				await db
					.select({ at: operationPublicLinks.revokedAt })
					.from(operationPublicLinks)
					.where(eq(operationPublicLinks.id, id))
			)[0]?.at

		expect(await orgStatus(agentOrgPending.id)).toBe('CANCELLED')
		expect(await orgStatus(agentOrgAccepted.id)).toBe('ACCEPTED')
		expect(await orgStatus(humanOrg.id)).toBe('PENDING')
		expect(await opStatus(agentOp.id)).toBe('CANCELLED')
		expect(await opStatus(humanOp.id)).toBe('PENDING')
		expect(await joinRevoked(agentJoin.id)).toBeInstanceOf(Date)
		expect(await joinRevoked(humanJoin.id)).toBeNull()
		expect(await publicRevoked(agentPublic.id)).toBeInstanceOf(Date)
		expect(await publicRevoked(humanPublic.id)).toBeNull()
		// The Agent's public link service account is signed out everywhere.
		const serviceSessions = (serviceUserId: string) =>
			db.select().from(sessions).where(eq(sessions.userId, serviceUserId))
		expect(await serviceSessions(agentPublic.serviceUserId)).toHaveLength(0)
		expect(await serviceSessions(humanPublic.serviceUserId)).not.toHaveLength(0)

		// Re-enabling restores nothing.
		await mutate('instanceAgent.enable', ctx.bossHeaders, { agentUserId: ctx.agentId })
		expect(await orgStatus(agentOrgPending.id)).toBe('CANCELLED')
		expect(await joinRevoked(agentJoin.id)).toBeInstanceOf(Date)

		const [entry] = await db
			.select({ metadata: instanceAuditLog.metadata })
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.targetId, ctx.agentId))
			.then((rows) => rows.filter((row) => row.metadata && 'cancelled' in row.metadata))
		expect(entry?.metadata).toMatchObject({
			cancelled: {
				organizationInvitations: 1,
				operationInvitations: 1,
				joinLinks: 1,
				publicLinks: 1,
			},
		})
	})

	it("refuses to complete a shell account from the Agent's cancelled invitations", async () => {
		const ctx = await setup()
		const shellUser = async () => {
			const user = {
				id: crypto.randomUUID(),
				name: '',
				email: `shell-${crypto.randomUUID()}@example.test`,
			}
			await db.insert(users).values(user)
			return user
		}
		const [orgShell, opShell] = [await shellUser(), await shellUser()]
		const orgInvitationId = crypto.randomUUID()
		const opInvitationId = crypto.randomUUID()
		await db.insert(organizationInvitations).values({
			id: orgInvitationId,
			organizationId: ctx.organizationId,
			email: orgShell.email,
			role: 'MEMBER',
			expiresAt: inOneDay(),
			invitedBy: ctx.agentId,
		})
		await db.insert(operationInvitations).values({
			id: opInvitationId,
			operationId: ctx.operationId,
			email: opShell.email,
			role: 'MEMBER',
			expiresAt: inOneDay(),
			invitedBy: ctx.agentId,
		})

		const disabled = await mutate('instanceAgent.disable', ctx.bossHeaders, {
			agentUserId: ctx.agentId,
		})
		expect(disabled.status).toBe(200)

		const complete = (path: string, invitationId: string) =>
			mutate(
				`${path}.completeShellAccount`,
				{},
				{ invitationId, code: 'emailed', name: 'Invité', newPassword: PASSWORD },
			)
		expect((await complete('organizationInvitation', orgInvitationId)).status).toBe(400)
		expect((await complete('operationInvitation', opInvitationId)).status).toBe(400)

		const credentials = (userId: string) =>
			db
				.select()
				.from(accounts)
				.where(and(eq(accounts.userId, userId), eq(accounts.providerId, 'credential')))
		expect(await credentials(orgShell.id)).toHaveLength(0)
		expect(await credentials(opShell.id)).toHaveLength(0)
	})
})
