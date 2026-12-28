import { auth, db, instanceManagers } from '@faufil/db'
// What the `/mcp` integration tests share: accounts, an Agent and its key,
// an Organization with an Operation, and a real MCP client of the app.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { expect } from 'vitest'

import { app } from './index'

const PASSWORD = 'correct-horse-battery-staple'

export async function signUp() {
	const email = `mcp-test-${crypto.randomUUID()}@example.test`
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

export async function trpc<T>(
	kind: 'query' | 'mutation',
	path: string,
	headers: Record<string, string>,
	input?: unknown,
) {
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

export async function createAgent() {
	const boss = await signUp()
	await db.insert(instanceManagers).values({ userId: boss.userId })
	const created = await trpc<{ userId: string; key: string }>(
		'mutation',
		'instanceAgent.create',
		{ cookie: boss.cookie },
		{ name: 'Agent MCP' },
	)
	expect(created.status).toBe(200)
	return { boss, ...created.data }
}

export async function organizationWithOperation() {
	const admin = await signUp()
	const headers = { cookie: admin.cookie }
	const organization = await trpc<{ id: string }>('mutation', 'organization.create', headers, {
		name: `Org ${crypto.randomUUID()}`,
		tag: crypto.randomUUID().slice(0, 8),
	})
	const operation = await trpc<{ id: string }>('mutation', 'operation.create', headers, {
		owningOrganizationId: organization.data.id,
		name: 'Sortie',
		type: 'TRAINING',
	})
	return { headers, organizationId: organization.data.id, operationId: operation.data.id }
}

// A client of the real app: the SDK's own HTTP transport, with `fetch` pointed at it.
export async function connect(headers: Record<string, string>) {
	const transport = new StreamableHTTPClientTransport(new URL('http://navis.test/mcp'), {
		requestInit: { headers },
		fetch: async (url, init) => app.request(String(url), init as RequestInit),
	})
	const client = new Client({ name: 'test-client', version: '1.0.0' })
	await client.connect(transport)
	return client
}

export type ToolText = { isError?: boolean; content: Array<{ type: string; text: string }> }
export const textOf = (result: unknown) => (result as ToolText).content[0]?.text ?? ''
export const jsonOf = (result: unknown) => JSON.parse(textOf(result))

// An Organization with one Operation, and an Agent added to the Organization with `role`.
export async function agentInOrganization(role: 'ADMIN' | 'EDITOR' | 'MEMBER') {
	const agent = await createAgent()
	const org = await organizationWithOperation()
	await trpc('mutation', 'organizationAgent.add', org.headers, {
		organizationId: org.organizationId,
		agentUserId: agent.userId,
		role,
	})
	return { agent, org }
}

export async function firstIdOf(
	path: string,
	org: { headers: Record<string, string>; operationId: string },
) {
	const rows = await trpc<Array<{ id: string }>>('query', path, org.headers, {
		operationId: org.operationId,
	})
	return rows.data[0]?.id
}

export async function createAssetIn(org: {
	headers: Record<string, string>
	organizationId: string
	operationId: string
}) {
	const asset = await trpc<{ id: string; statusId: string }>(
		'mutation',
		'asset.create',
		org.headers,
		{
			operationId: org.operationId,
			organizationId: org.organizationId,
			name: 'Alpha',
			assetTypeId: await firstIdOf('assetType.list', org),
			statusId: await firstIdOf('assetStatus.list', org),
		},
	)
	return asset.data
}
