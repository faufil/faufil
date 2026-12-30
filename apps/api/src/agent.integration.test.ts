// Agents, end to end over the real HTTP surface: an Instance Manager
// creates one, an Organization Admin brings it in, and its key acts with its Roles.
import {
	agents,
	and,
	auth,
	authMembers,
	db,
	eq,
	instanceAuditLog,
	instanceManagers,
	logEntries,
	observeMagicLinkToken,
	observeResetPasswordUrl,
	operationMembers,
	organizations,
	pool,
} from '@faufil/db'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { app } from './index'

const PASSWORD = 'correct-horse-battery-staple'

afterAll(async () => {
	await pool.end()
})

type Headers = Record<string, string>

async function signUp(): Promise<{ userId: string; email: string; cookie: string }> {
	const email = `agent-test-${crypto.randomUUID()}@example.test`
	const result = await auth.api.signUpEmail({
		body: { email, password: PASSWORD, name: 'Human' },
	})
	const res = await signIn(email)
	const cookie = res.headers
		.getSetCookie()
		.map((value) => value.split(';')[0])
		.join('; ')
	return { userId: result.user.id, email, cookie }
}

function signIn(email: string) {
	return app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ email, password: PASSWORD }),
	})
}

async function call<T>(
	kind: 'query' | 'mutation',
	path: string,
	headers: Headers,
	input?: unknown,
): Promise<{ status: number; data: T }> {
	const query =
		kind === 'query' && input !== undefined
			? `?input=${encodeURIComponent(JSON.stringify(input))}`
			: ''
	const res = await app.request(`/trpc/${path}${query}`, {
		method: kind === 'query' ? 'GET' : 'POST',
		headers: { 'content-type': 'application/json', ...headers },
		body: kind === 'mutation' ? JSON.stringify(input ?? {}) : undefined,
	})
	const body = (await res.json()) as { result?: { data: T } }
	return { status: res.status, data: body.result?.data as T }
}

async function manager() {
	const user = await signUp()
	await db.insert(instanceManagers).values({ userId: user.userId })
	return user
}

async function createAgent() {
	const boss = await manager()
	const created = await call<{ userId: string; key: string }>(
		'mutation',
		'instanceAgent.create',
		{ cookie: boss.cookie },
		{ name: 'Agent debug' },
	)
	expect(created.status).toBe(200)
	const { userId, key } = created.data
	return { boss, userId, key, headers: { 'x-api-key': key } }
}

// An Organization, its human Admin, and one Operation of theirs.
async function organizationWithOperation() {
	const admin = await signUp()
	const headers = { cookie: admin.cookie }
	const organization = await call<{ id: string }>('mutation', 'organization.create', headers, {
		name: `Org ${crypto.randomUUID()}`,
		tag: crypto.randomUUID().slice(0, 8),
	})
	expect(organization.status).toBe(200)
	const operation = await call<{ id: string }>('mutation', 'operation.create', headers, {
		owningOrganizationId: organization.data.id,
		name: 'Sortie',
		type: 'TRAINING',
	})
	expect(operation.status).toBe(200)
	return { headers, organizationId: organization.data.id, operationId: operation.data.id }
}

function refusalsOf(agentUserId: string) {
	return db
		.select()
		.from(instanceAuditLog)
		.where(
			and(
				eq(instanceAuditLog.actorUserId, agentUserId),
				eq(instanceAuditLog.action, 'agent.call.refused'),
			),
		)
}

describe('Agents', () => {
	it('shows the key once, and keeps Agent keys out of the instance key list', async () => {
		const { boss, userId, key } = await createAgent()
		expect(key).toMatch(/^nvk_/)

		const listed = await call<Array<{ userId: string }>>('query', 'instanceAgent.list', {
			cookie: boss.cookie,
		})
		expect(listed.data.find((agent) => agent.userId === userId)).toMatchObject({
			name: 'Agent debug',
			createdByName: 'Human',
			disabled: false,
			organizations: [],
		})
		expect(JSON.stringify(listed.data)).not.toContain(key)

		const apiKeys = await call<Array<{ ownerUserId: string }>>('query', 'instanceApiKey.list', {
			cookie: boss.cookie,
		})
		expect(apiKeys.data.some((row) => row.ownerUserId === userId)).toBe(false)
	})

	it('refuses instanceAgent to anyone but an Instance Manager', async () => {
		const user = await signUp()
		const headers = { cookie: user.cookie }
		const input = { agentUserId: 'whoever' }

		expect((await call('query', 'instanceAgent.list', headers)).status).toBe(403)
		expect((await call('mutation', 'instanceAgent.create', headers, { name: 'x' })).status).toBe(
			403,
		)
		for (const path of ['rotateKey', 'disable', 'enable']) {
			expect((await call('mutation', `instanceAgent.${path}`, headers, input)).status).toBe(403)
		}
	})

	it('acts with its Operation Role and signs the Journal', async () => {
		const agent = await createAgent()
		const org = await organizationWithOperation()
		const { organizationId, operationId } = org

		// Not a member yet: it sees neither the Organization nor the Operation.
		const before = await call<unknown[]>('query', 'organization.list', agent.headers)
		expect(before.data).toEqual([])
		expect(
			(await call('query', 'operationMember.list', agent.headers, { operationId })).status,
		).toBe(403)

		const added = await call('mutation', 'organizationAgent.add', org.headers, {
			organizationId,
			agentUserId: agent.userId,
			role: 'ADMIN',
		})
		expect(added.status).toBe(200)

		const members = await call<Array<{ userId: string; isAgent: boolean }>>(
			'query',
			'organizationMember.list',
			org.headers,
			{ organizationId },
		)
		expect(members.data.find((member) => member.userId === agent.userId)?.isAgent).toBe(true)
		expect(members.data.filter((member) => member.isAgent)).toHaveLength(1)

		const promote = (role: string) =>
			call('mutation', 'operationMember.selfPromote', agent.headers, {
				operationId,
				organizationId,
				role,
			})
		const firstId = async (path: string) =>
			(await call<Array<{ id: string }>>('query', path, org.headers, { operationId })).data[0]?.id
		const assetTypeId = await firstId('assetType.list')
		const statusId = await firstId('assetStatus.list')
		const createAsset = () =>
			call('mutation', 'asset.create', agent.headers, {
				operationId,
				organizationId,
				name: 'Alpha',
				assetTypeId,
				statusId,
			})

		expect((await promote('OBSERVER')).status).toBe(200)
		const operationMembers = await call<Array<{ userId: string; isAgent: boolean }>>(
			'query',
			'operationMember.list',
			agent.headers,
			{ operationId },
		)
		expect(operationMembers.status).toBe(200)
		expect(operationMembers.data.find((member) => member.userId === agent.userId)?.isAgent).toBe(
			true,
		)
		expect((await createAsset()).status).toBe(403)
		// An ordinary role refusal is not a closed door: nothing for the register.
		expect(await refusalsOf(agent.userId)).toHaveLength(0)

		expect((await promote('EDITOR')).status).toBe(200)
		expect((await createAsset()).status).toBe(200)

		// The Journal write is fire-and-forget (`logSystemEvent`).
		await vi.waitFor(async () => {
			const journal = await db
				.select()
				.from(logEntries)
				.where(eq(logEntries.operationId, operationId))
			expect(journal.some((entry) => entry.authorId === agent.userId)).toBe(true)
		})
	})

	it('keeps closed routers shut even for an Organization Admin, and records it', async () => {
		const agent = await createAgent()
		const org = await organizationWithOperation()
		await call('mutation', 'organizationAgent.add', org.headers, {
			organizationId: org.organizationId,
			agentUserId: agent.userId,
			role: 'ADMIN',
		})

		const refused = [
			call('query', 'account.hasPassword', agent.headers),
			call('query', 'session.listMine', agent.headers),
			call('query', 'instanceApiKey.list', agent.headers),
			call('query', 'instanceAgent.list', agent.headers),
			call('query', 'instanceAdmin.listManagers', agent.headers),
			call('query', 'organizationAgent.listAvailable', agent.headers, {
				organizationId: org.organizationId,
			}),
			// Outside those routers, stopped by `requireInstanceManager`.
			call('query', 'organizationProvisioningInvite.list', agent.headers),
		]
		for (const result of await Promise.all(refused)) expect(result.status).toBe(403)

		const rows = await refusalsOf(agent.userId)
		expect(rows).toHaveLength(refused.length)
		expect(rows.every((row) => row.metadata?.origin === 'mcp')).toBe(true)
	})

	it('is refused by every public procedure, and records it', async () => {
		const agent = await createAgent()

		expect((await call('query', 'setup.status', agent.headers)).status).toBe(403)
		expect((await call('mutation', 'tracker.report', agent.headers, {})).status).toBe(403)

		const rows = await refusalsOf(agent.userId)
		expect(rows.map((row) => row.metadata?.path).sort()).toEqual(['setup.status', 'tracker.report'])
	})

	it('can neither be invited nor accept its way in, nor hold a stream open', async () => {
		const agent = await createAgent()
		const org = await organizationWithOperation()
		const email = `agent-${agent.userId}@agent.faufil.invalid`

		const invitedToOrganization = await call(
			'mutation',
			'organizationInvitation.create',
			org.headers,
			{ organizationId: org.organizationId, email, role: 'MEMBER' },
		)
		expect(invitedToOrganization.status).toBe(400)
		const invitedToOperation = await call('mutation', 'operationInvitation.create', org.headers, {
			operationId: org.operationId,
			organizationId: org.organizationId,
			email: email.toUpperCase(),
			role: 'OBSERVER',
		})
		expect(invitedToOperation.status).toBe(400)

		for (const path of [
			'organizationInvitation.accept',
			'operationInvitation.accept',
			'operationJoinLink.join',
		]) {
			expect((await call('mutation', path, agent.headers, {})).status).toBe(403)
		}

		const stream = await app.request('/trpc/realtime.subscribe', {
			headers: { ...agent.headers, accept: 'text/event-stream' },
		})
		await stream.body?.cancel()
		const paths = (await refusalsOf(agent.userId)).map((row) => row.metadata?.path)
		expect(paths).toContain('realtime.subscribe')
	})

	it('cannot be made an Instance Manager', async () => {
		const agent = await createAgent()

		const granted = await call(
			'mutation',
			'instanceAdmin.grant',
			{ cookie: agent.boss.cookie },
			{ userId: agent.userId },
		)

		expect(granted.status).toBe(400)
	})

	it('cannot sign in by password, magic link or reset link', async () => {
		const agent = await createAgent()
		const email = `agent-${agent.userId}@agent.faufil.invalid`

		expect((await signIn(email)).status).toBe(401)

		let magicToken = ''
		observeMagicLinkToken((info) => {
			magicToken = info.token
		})
		await auth.api.signInMagicLink({
			body: { email, metadata: { client: 'service-account' } },
			headers: new globalThis.Headers(),
		})
		observeMagicLinkToken(null)
		expect(magicToken).not.toBe('')
		await expect(
			auth.api.magicLinkVerify({
				query: { token: magicToken },
				headers: new globalThis.Headers(),
			}),
		).rejects.toThrow()

		// Even through a completed password reset, no login account appears.
		let resetUrl = ''
		observeResetPasswordUrl((info) => {
			resetUrl = info.url
		})
		await auth.api.requestPasswordReset({ body: { email } })
		observeResetPasswordUrl(null)
		const token = new URL(resetUrl).pathname.split('/').at(-1) ?? ''
		await auth.api.resetPassword({ body: { token, newPassword: PASSWORD } }).catch(() => {})
		expect((await signIn(email)).status).toBe(401)
	})

	it('only lets an Organization Admin add an Agent', async () => {
		const agent = await createAgent()
		const org = await organizationWithOperation()
		const editor = await signUp()
		const [organization] = await db
			.select()
			.from(organizations)
			.where(eq(organizations.id, org.organizationId))
		await db.insert(authMembers).values({
			id: crypto.randomUUID(),
			organizationId: organization?.betterAuthOrganizationId ?? '',
			userId: editor.userId,
			organizationRole: 'EDITOR',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})
		const input = {
			organizationId: org.organizationId,
			agentUserId: agent.userId,
			role: 'MEMBER',
		}

		const byEditor = await call(
			'mutation',
			'organizationAgent.add',
			{ cookie: editor.cookie },
			input,
		)
		expect(byEditor.status).toBe(403)

		// Removed then added again: the same membership comes back.
		expect((await call('mutation', 'organizationAgent.add', org.headers, input)).status).toBe(200)
		expect((await call('mutation', 'organizationAgent.add', org.headers, input)).status).toBe(409)
		const removed = await call('mutation', 'organizationMember.remove', org.headers, {
			organizationId: org.organizationId,
			userId: agent.userId,
		})
		expect(removed.status).toBe(200)
		expect((await call('mutation', 'organizationAgent.add', org.headers, input)).status).toBe(200)
	})

	// The list shows each Organization's Role and the number of Operations.
	it('lists its Organizations with their Role and counts its Operations', async () => {
		const agent = await createAgent()
		const org = await organizationWithOperation()
		const add = await call('mutation', 'organizationAgent.add', org.headers, {
			organizationId: org.organizationId,
			agentUserId: agent.userId,
			role: 'EDITOR',
		})
		expect(add.status).toBe(200)
		await db.insert(operationMembers).values({
			id: crypto.randomUUID(),
			operationId: org.operationId,
			userId: agent.userId,
			organizationId: org.organizationId,
			role: 'OBSERVER',
		})

		const list = await call<{ userId: string; organizations: unknown[]; operationCount: number }[]>(
			'query',
			'instanceAgent.list',
			{ cookie: agent.boss.cookie },
		)
		const listed = list.data.find((row) => row.userId === agent.userId)
		expect(listed?.organizations).toEqual([
			{
				id: org.organizationId,
				name: expect.any(String),
				tag: expect.any(String),
				logoUrl: null,
				role: 'EDITOR',
			},
		])
		expect(listed?.operationCount).toBe(1)
	})

	it('renames an Agent, for an Instance Manager only', async () => {
		const agent = await createAgent()
		const input = { agentUserId: agent.userId, name: '  Tableau de bord  ' }
		const outsider = await signUp()
		const refused = await call(
			'mutation',
			'instanceAgent.rename',
			{ cookie: outsider.cookie },
			input,
		)
		expect(refused.status).toBe(403)

		const renamed = await call<{ name: string }>(
			'mutation',
			'instanceAgent.rename',
			{ cookie: agent.boss.cookie },
			input,
		)
		expect(renamed.status).toBe(200)
		expect(renamed.data.name).toBe('Tableau de bord')
		const [audit] = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.targetId, agent.userId),
					eq(instanceAuditLog.action, 'agent.renamed'),
				),
			)
		expect(audit?.description).toBe('Agent « Agent debug » renommé « Tableau de bord »')
	})

	it('is cut off on the next call after disable, and needs a new key after enable', async () => {
		const agent = await createAgent()
		const headers = { cookie: agent.boss.cookie }
		const input = { agentUserId: agent.userId }
		expect((await call('query', 'organization.list', agent.headers)).status).toBe(200)

		const rotated = await call<{ key: string }>(
			'mutation',
			'instanceAgent.rotateKey',
			headers,
			input,
		)
		expect((await call('query', 'organization.list', agent.headers)).status).toBe(401)
		const fresh = { 'x-api-key': rotated.data.key }
		expect((await call('query', 'organization.list', fresh)).status).toBe(200)

		expect((await call('mutation', 'instanceAgent.disable', headers, input)).status).toBe(200)
		expect((await call('query', 'organization.list', fresh)).status).toBe(401)
		expect((await call('mutation', 'instanceAgent.rotateKey', headers, input)).status).toBe(409)

		expect((await call('mutation', 'instanceAgent.enable', headers, input)).status).toBe(200)
		expect((await call('query', 'organization.list', fresh)).status).toBe(401)
		const [row] = await db.select().from(agents).where(eq(agents.userId, agent.userId))
		expect(row?.disabledAt).toBeNull()

		const actions = await db
			.select({ action: instanceAuditLog.action })
			.from(instanceAuditLog)
			.where(eq(instanceAuditLog.targetId, agent.userId))
		expect(actions.map((entry) => entry.action).sort()).toEqual([
			'agent.created',
			'agent.disabled',
			'agent.enabled',
			'agent.keyRotated',
		])
	})
})
