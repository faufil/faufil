// `/mcp` reads at most this much. A JSON-RPC tool call is a few kilobytes, a
// detailed polygon a few hundred. Checked before the key is looked up, so an anonymous
// caller cannot make the server read a large body. `bodyLimit` also counts a body sent
// without a Content-Length.
import { bodyLimit } from 'hono/body-limit'

export const MAX_MCP_BODY_BYTES = 1024 * 1024

// The JSON-RPC "server error" code, the one the SDK transport uses for its own refusals.
const SERVER_ERROR = -32000

export const mcpBodyLimit = bodyLimit({
	maxSize: MAX_MCP_BODY_BYTES,
	onError: (c) =>
		c.json(
			{
				jsonrpc: '2.0',
				error: { code: SERVER_ERROR, message: 'Request body too large' },
				id: null,
			},
			413,
		),
})
