// How a tool answers: JSON text, or an error carrying the procedure's code.
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import { type Refusal, refusalText } from './refusal-text'
import { type AgentSession, callProcedure } from './seam'

// A `z.void()` procedure resolves to `undefined`, which `JSON.stringify` turns into
// `undefined` rather than a string: the client saw "Invalid tools/call result" for an action
// that was done, and retried it.
export const text = (value: unknown): CallToolResult => ({
	content: [
		{ type: 'text', text: JSON.stringify(value === undefined ? { ok: true } : value, null, 2) },
	],
})

export const failure = (code: string, message: string): CallToolResult => ({
	isError: true,
	content: [{ type: 'text', text: `${code}: ${message}` }],
})

// A refused call as the Agent reads it: `code: message`, with a sentence when the
// procedure gave none. `input` is what the call aimed at, to name the Agent's Role.
export async function refused(
	session: AgentSession,
	refusal: Refusal,
	input: unknown,
): Promise<CallToolResult> {
	return failure(refusal.code, await refusalText(session, refusal, input))
}

// Runs a procedure and either hands its data to `shape` or turns its error into a tool error.
export async function run<T>(
	session: AgentSession,
	path: string,
	input: unknown,
	shape: (data: T) => unknown,
): Promise<CallToolResult> {
	const result = await callProcedure(session, path, input)
	return result.ok ? text(shape(result.data as T)) : refused(session, result, input)
}
