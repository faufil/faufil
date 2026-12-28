// -§5 — `/mcp` end to end: a real MCP client (the official SDK, the
// same one other clients are built on) talks to the real app over the specification's
// Streamable HTTP, with an Agent's key.
import { and, assetPositionHistory, db, eq, instanceAuditLog, logEntries, pool } from '@faufil/db'
import { afterAll, describe, expect, it, vi } from 'vitest'

import { app } from '../index'
import {
	type ToolText,
	connect,
	createAgent,
	jsonOf,
	organizationWithOperation,
	signUp,
	textOf,
	trpc,
} from '../mcp-test-helpers'

afterAll(async () => {
	await pool.end()
})

describe('/mcp', () => {
	it('answers 401, with no tool, without a key, with an unknown key or a disabled Agent', async () => {
		const post = (headers: Record<string, string>) =>
			app.request('/mcp', {
				method: 'POST',
				headers: {
					'content-type': 'application/json',
					accept: 'application/json, text/event-stream',
					...headers,
				},
				body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
			})
		expect((await post({})).status).toBe(401)
		expect((await post({ authorization: 'Bearer nvk_unknown' })).status).toBe(401)
		expect((await post({ 'x-api-key': 'nvk_unknown' })).status).toBe(401)

		const agent = await createAgent()
		expect((await post({ authorization: `Bearer ${agent.key}` })).status).toBe(200)
		const disabled = await trpc(
			'mutation',
			'instanceAgent.disable',
			{ cookie: agent.boss.cookie },
			{
				agentUserId: agent.userId,
			},
		)
		expect(disabled.status).toBe(200)
		expect((await post({ authorization: `Bearer ${agent.key}` })).status).toBe(401)
	})

	it('does not take a session bearer or cookie for a key', async () => {
		const human = await signUp()
		const res = await app.request('/mcp', {
			method: 'POST',
			headers: { 'content-type': 'application/json', cookie: human.cookie },
			body: '{}',
		})
		expect(res.status).toBe(401)
	})

	it('lists the tools and answers faufil_whoami, with Bearer and with x-api-key', async () => {
		const agent = await createAgent()
		const org = await organizationWithOperation()
		await trpc('mutation', 'organizationAgent.add', org.headers, {
			organizationId: org.organizationId,
			agentUserId: agent.userId,
			role: 'EDITOR',
		})

		const variants: Record<string, string>[] = [
			{ authorization: `Bearer ${agent.key}` },
			{ 'x-api-key': agent.key },
		]
		for (const headers of variants) {
			const client = await connect(headers)
			const { tools } = await client.listTools()
			expect(tools.map((tool) => tool.name).sort()).toEqual([
				'faufil_asset_positions',
				'faufil_call',
				'faufil_list_operations',
				'faufil_list_procedures',
				'faufil_operation_summary',
				'faufil_whoami',
			])
			const whoami = jsonOf(await client.callTool({ name: 'faufil_whoami', arguments: {} }))
			expect(whoami.agent).toMatchObject({ userId: agent.userId, name: 'Agent MCP' })
			expect(whoami.organizations).toEqual([
				expect.objectContaining({ organizationId: org.organizationId, role: 'EDITOR' }),
			])
			await client.close()
		}
	})

	it('reads an Operation through the authored tools', async () => {
		const agent = await createAgent()
		const org = await organizationWithOperation()
		await trpc('mutation', 'organizationAgent.add', org.headers, {
			organizationId: org.organizationId,
			agentUserId: agent.userId,
			role: 'ADMIN',
		})
		await trpc(
			'mutation',
			'operationMember.selfPromote',
			{ 'x-api-key': agent.key },
			{
				operationId: org.operationId,
				organizationId: org.organizationId,
				role: 'EDITOR',
			},
		)
		const client = await connect({ authorization: `Bearer ${agent.key}` })

		const operations = jsonOf(
			await client.callTool({ name: 'faufil_list_operations', arguments: {} }),
		)
		expect(operations).toEqual([
			expect.objectContaining({
				operationId: org.operationId,
				type: 'TRAINING',
				myRole: 'EDITOR',
			}),
		])
		const summary = jsonOf(
			await client.callTool({
				name: 'faufil_operation_summary',
				arguments: { operationId: org.operationId },
			}),
		)
		expect(summary.operation.id).toBe(org.operationId)
		expect(
			summary.members.some(
				(m: { userId: string; isAgent: boolean }) => m.userId === agent.userId && m.isAgent,
			),
		).toBe(true)

		const stranger = await organizationWithOperation()
		const refused = (await client.callTool({
			name: 'faufil_operation_summary',
			arguments: { operationId: stranger.operationId },
		})) as ToolText
		expect(refused.isError).toBe(true)
		expect(textOf(refused)).toContain('FORBIDDEN')
		await client.close()
	})

	it('lists the callable catalogue without the closed routers, and refuses a closed path', async () => {
		const agent = await createAgent()
		const client = await connect({ authorization: `Bearer ${agent.key}` })

		const catalogue = jsonOf(
			await client.callTool({ name: 'faufil_list_procedures', arguments: {} }),
		) as string[]
		const paths = catalogue.map((line) => line.split(' ')[0] ?? '')
		expect(paths).toContain('operation.list')
		for (const closed of [
			'account.',
			'session.',
			'instanceApiKey.',
			'instanceAgent.',
			'instanceAdmin.',
			'organizationAgent.',
			'organizationInvitation.accept',
		]) {
			expect(paths.some((path) => path.startsWith(closed))).toBe(false)
		}
		expect(catalogue).toContain('asset.list (query) Input: operationId')
		const byPath = { name: 'faufil_list_procedures', arguments: { filter: 'ASSET.LIST' } }
		const filtered = jsonOf(await client.callTool(byPath)) as Array<{ path: string }>
		expect(filtered.map((entry) => entry.path)).toEqual(['asset.list'])

		const closedCall = (await client.callTool({
			name: 'faufil_call',
			arguments: { path: 'instanceAgent.list' },
		})) as ToolText
		expect(closedCall.isError).toBe(true)
		expect(textOf(closedCall)).toContain('FORBIDDEN')
		const unknown = (await client.callTool({
			name: 'faufil_call',
			arguments: { path: 'nope.nothing' },
		})) as ToolText
		expect(textOf(unknown)).toContain('NOT_FOUND')

		const refusals = await db
			.select()
			.from(instanceAuditLog)
			.where(
				and(
					eq(instanceAuditLog.actorUserId, agent.userId),
					eq(instanceAuditLog.action, 'agent.call.refused'),
				),
			)
		expect(refusals.length).toBeGreaterThan(0)
		await client.close()
	})

	it('faufil_call returns FORBIDDEN for a mutation the Role does not allow, and signs what it allows', async () => {
		const agent = await createAgent()
		const org = await organizationWithOperation()
		await trpc('mutation', 'organizationAgent.add', org.headers, {
			organizationId: org.organizationId,
			agentUserId: agent.userId,
			role: 'ADMIN',
		})
		const headers = { 'x-api-key': agent.key }
		const promote = (role: string) =>
			trpc('mutation', 'operationMember.selfPromote', headers, {
				operationId: org.operationId,
				organizationId: org.organizationId,
				role,
			})
		const firstId = async (path: string) =>
			(
				await trpc<Array<{ id: string }>>('query', path, org.headers, {
					operationId: org.operationId,
				})
			).data[0]?.id
		const input = {
			operationId: org.operationId,
			organizationId: org.organizationId,
			name: 'Alpha',
			assetTypeId: await firstId('assetType.list'),
			statusId: await firstId('assetStatus.list'),
		}
		const client = await connect({ authorization: `Bearer ${agent.key}` })
		const createAsset = async () =>
			(await client.callTool({
				name: 'faufil_call',
				arguments: { path: 'asset.create', input },
			})) as ToolText

		await promote('OBSERVER')
		const refused = await createAsset()
		expect(refused.isError).toBe(true)
		expect(textOf(refused)).toContain('FORBIDDEN')

		await promote('EDITOR')
		const created = await createAsset()
		expect(created.isError).toBeFalsy()
		expect(jsonOf(created)).toMatchObject({ name: 'Alpha' })

		await vi.waitFor(async () => {
			const journal = await db
				.select()
				.from(logEntries)
				.where(eq(logEntries.operationId, org.operationId))
			expect(journal.some((entry) => entry.authorId === agent.userId)).toBe(true)
		})
		await client.close()
	})

	it('faufil_asset_positions renames from/to to since/until and reports truncated', async () => {
		const agent = await createAgent()
		const org = await organizationWithOperation()
		await trpc('mutation', 'organizationAgent.add', org.headers, {
			organizationId: org.organizationId,
			agentUserId: agent.userId,
			role: 'ADMIN',
		})
		await trpc(
			'mutation',
			'operationMember.selfPromote',
			{ 'x-api-key': agent.key },
			{ operationId: org.operationId, organizationId: org.organizationId, role: 'EDITOR' },
		)
		const firstId = async (path: string) =>
			(
				await trpc<Array<{ id: string }>>('query', path, org.headers, {
					operationId: org.operationId,
				})
			).data[0]?.id
		const asset = await trpc<{ id: string }>('mutation', 'asset.create', org.headers, {
			operationId: org.operationId,
			organizationId: org.organizationId,
			name: 'Alpha',
			assetTypeId: await firstId('assetType.list'),
			statusId: await firstId('assetStatus.list'),
		})
		await db.insert(assetPositionHistory).values(
			['2026-06-01T10:00:00Z', '2026-06-01T08:00:00Z'].map((capturedAt) => ({
				id: crypto.randomUUID(),
				assetId: asset.data.id,
				operationId: org.operationId,
				lat: 48.85,
				lon: 2.35,
				capturedAt: new Date(capturedAt),
			})),
		)
		const client = await connect({ authorization: `Bearer ${agent.key}` })
		const result = jsonOf(
			await client.callTool({
				name: 'faufil_asset_positions',
				arguments: {
					operationId: org.operationId,
					assetId: asset.data.id,
					from: '2026-06-01T09:00:00Z',
					to: '2026-06-01T11:00:00Z',
				},
			}),
		)
		expect(result.truncated).toBe(false)
		expect(result.points).toHaveLength(1)
		expect(result.points[0]).toMatchObject({ assetId: asset.data.id, lat: 48.85, lon: 2.35 })
		await client.close()
	})

	it('faufil_call answers NOT_FOUND for a path inherited from Object.prototype', async () => {
		const agent = await createAgent()
		const client = await connect({ authorization: `Bearer ${agent.key}` })
		for (const path of ['constructor', 'toString', '__proto__']) {
			const result = (await client.callTool({
				name: 'faufil_call',
				arguments: { path },
			})) as ToolText
			expect(result.isError).toBe(true)
			expect(textOf(result)).toContain('NOT_FOUND')
		}
		await client.close()
	})
})
