// `/mcp` refuses a body over its cap, with or without a key.
import { pool } from '@faufil/db'
import { afterAll, expect, it } from 'vitest'

import { app } from '../index'
import { createAgent } from '../mcp-test-helpers'
import { MAX_MCP_BODY_BYTES } from './body-limit'

afterAll(async () => {
	await pool.end()
})

it('refuses a body over the cap, before the key is checked', async () => {
	const oversized = JSON.stringify({
		jsonrpc: '2.0',
		id: 1,
		method: 'tools/call',
		params: {
			name: 'faufil_call',
			arguments: { path: 'x', input: 'a'.repeat(MAX_MCP_BODY_BYTES) },
		},
	})
	const post = (headers: Record<string, string>) =>
		app.request('/mcp', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream',
				...headers,
			},
			body: oversized,
		})
	expect((await post({})).status).toBe(413)
	const agent = await createAgent()
	const refused = await post({ authorization: `Bearer ${agent.key}` })
	expect(refused.status).toBe(413)
	expect(await refused.json()).toMatchObject({ error: { code: -32000 } })
})
