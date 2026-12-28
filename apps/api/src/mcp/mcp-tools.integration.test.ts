// The tool answers a client got wrong on production: a void procedure taken for a
// failure, Moyen status always null, an empty Operation list, a thinned track reported
// whole, a catalogue too long to read, and a refusal with no message.
import { assetPositionHistory, db, pool } from '@faufil/db'
import { afterAll, describe, expect, it } from 'vitest'

import {
	type ToolText,
	agentInOrganization,
	connect,
	createAssetIn,
	jsonOf,
	textOf,
	trpc,
} from '../mcp-test-helpers'

afterAll(async () => {
	await pool.end()
})

async function editorAgentInOperation() {
	const { agent, org } = await agentInOrganization('ADMIN')
	await trpc(
		'mutation',
		'operationMember.selfPromote',
		{ 'x-api-key': agent.key },
		{ operationId: org.operationId, organizationId: org.organizationId, role: 'EDITOR' },
	)
	const client = await connect({ authorization: `Bearer ${agent.key}` })
	return { agent, org, client }
}

describe('/mcp tool answers', () => {
	it('answers a valid text for a procedure that returns nothing', async () => {
		const { org, client } = await editorAgentInOperation()
		const asset = await createAssetIn(org)
		const deleted = (await client.callTool({
			name: 'faufil_call',
			arguments: { path: 'asset.delete', input: { id: asset.id } },
		})) as ToolText
		expect(deleted.isError).toBeFalsy()
		expect(jsonOf(deleted)).toEqual({ ok: true })
		const assets = await trpc<unknown[]>('query', 'asset.list', org.headers, {
			operationId: org.operationId,
		})
		expect(assets.data).toEqual([])
		await client.close()
	})

	it('gives each Moyen its status label and code in faufil_operation_summary', async () => {
		const { org, client } = await editorAgentInOperation()
		const asset = await createAssetIn(org)
		const statuses = await trpc<Array<{ id: string; label: string | null; code: string | null }>>(
			'query',
			'assetStatus.list',
			org.headers,
			{ operationId: org.operationId },
		)
		const status = statuses.data.find((s) => s.id === asset.statusId)
		expect(status?.code).toBeTruthy()
		const summary = jsonOf(
			await client.callTool({
				name: 'faufil_operation_summary',
				arguments: { operationId: org.operationId },
			}),
		)
		expect(summary.assets).toEqual([
			expect.objectContaining({
				assetId: asset.id,
				status: { label: status?.label ?? null, code: status?.code },
			}),
		])
		await client.close()
	})

	it('lists the Operations of its Organizations where the Agent has no Role, with myRole null', async () => {
		const { agent, org } = await agentInOrganization('EDITOR')
		const client = await connect({ 'x-api-key': agent.key })
		const operations = jsonOf(
			await client.callTool({ name: 'faufil_list_operations', arguments: {} }),
		)
		expect(operations).toEqual([
			expect.objectContaining({
				operationId: org.operationId,
				owningOrganizationId: org.organizationId,
				myRole: null,
			}),
		])
		await client.close()
	})

	it('reports truncated when the step leaves points out, and keeps them all at stepMinutes 0', async () => {
		const { org, client } = await editorAgentInOperation()
		const asset = await createAssetIn(org)
		await db.insert(assetPositionHistory).values(
			['2026-06-01T10:00:00Z', '2026-06-01T10:00:20Z', '2026-06-01T10:05:00Z'].map(
				(capturedAt) => ({
					id: crypto.randomUUID(),
					assetId: asset.id,
					operationId: org.operationId,
					lat: 48.85,
					lon: 2.35,
					capturedAt: new Date(capturedAt),
				}),
			),
		)
		const track = async (stepMinutes?: number) =>
			jsonOf(
				await client.callTool({
					name: 'faufil_asset_positions',
					arguments: {
						operationId: org.operationId,
						assetId: asset.id,
						from: '2026-06-01T09:59:00Z',
						to: '2026-06-01T10:06:00Z',
						...(stepMinutes === undefined ? {} : { stepMinutes }),
					},
				}),
			)
		const thinned = await track()
		expect(thinned.points).toHaveLength(2)
		expect(thinned.truncated).toBe(true)
		const whole = await track(0)
		expect(whole.points).toHaveLength(3)
		expect(whole.truncated).toBe(false)
		await client.close()
	})

	it('explains a FORBIDDEN without a message with the Role the Agent holds', async () => {
		const { agent, org } = await agentInOrganization('EDITOR')
		const client = await connect({ 'x-api-key': agent.key })
		const call = (input: unknown) =>
			client.callTool({
				name: 'faufil_call',
				arguments: { path: 'operationJoinLink.list', input },
			}) as Promise<ToolText>
		const noRole = await call({ operationId: org.operationId })
		expect(noRole.isError).toBe(true)
		expect(textOf(noRole)).toBe(
			'FORBIDDEN: Your Role does not allow this. You have no Role in this Operation.',
		)
		await client.close()
	})

	it('lists paths with one line each without a filter, and the schemas with one', async () => {
		const { client } = await editorAgentInOperation()
		const unfiltered = await client.callTool({ name: 'faufil_list_procedures', arguments: {} })
		expect(textOf(unfiltered).length).toBeLessThan(30_000)
		const lines = jsonOf(unfiltered) as string[]
		const assetCreate = lines.find((line) => line.startsWith('asset.create '))
		expect(assetCreate).toMatch(/^asset\.create \(mutation\) Input: .*operationId/)

		const filtered = jsonOf(
			await client.callTool({
				name: 'faufil_list_procedures',
				arguments: { filter: 'asset.create' },
			}),
		) as Array<{ path: string; inputSchema: unknown }>
		expect(filtered.find((entry) => entry.path === 'asset.create')?.inputSchema).toMatchObject({
			type: 'object',
		})
		await client.close()
	})
})
