// `/mcp`: the MCP endpoint ("Streamable HTTP" of the specification,
// no client-specific extension). Stateless: one server and transport per request, plain
// JSON responses, so nothing is held between calls and a disabled Agent is cut at the next
// one. The key is read from `Authorization: Bearer` or `x-api-key`, never from the URL.

import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { Hono } from 'hono'

import { mcpBodyLimit } from './body-limit'
import { authenticateAgent } from './seam'
import { buildMcpServer } from './tools'

export const mcp = new Hono()
mcp.use('/', mcpBodyLimit)

mcp.all('/', async (c) => {
	const session = await authenticateAgent(c.req.raw.headers)
	if (!session) {
		return c.json({ error: 'UNAUTHORIZED' }, 401, { 'www-authenticate': 'Bearer' })
	}
	// Stateless transport: a GET (server-initiated stream) or DELETE (session end) has
	// nothing to serve, the transport answers 405 itself.
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true,
	})
	const server = buildMcpServer(session)
	await server.connect(transport)
	try {
		return await transport.handleRequest(c.req.raw)
	} finally {
		// The response is built; do not keep the per-request server alive.
		void server.close().catch(() => {})
	}
})
