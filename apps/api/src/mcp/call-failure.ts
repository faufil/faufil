// The MCP seam calls procedures in-process, so neither the `onError` of `/trpc/*`
// nor `trpcErrorFormatter` (HTTP response path only) ever runs for an Agent. This does
// their work for a failed call: a server fault goes to GlitchTip and the 5xx metric, its
// cause to the API logs with the procedure path (never the input), and the Agent gets the
// neutral message instead of the driver's text, which carries the SQL.
import { INTERNAL_SERVER_ERROR_MESSAGE } from '@faufil/shared'
import { TRPCError } from '@trpc/server'

import { trpcOnError } from '../monitoring'
import { countTrpcServerError, isTrpcServerFault } from '../navis-metrics-collector'

export type CallFailure = { ok: false; code: string; message: string }

export function callFailure(path: string, error: unknown): CallFailure {
	const trpcError =
		error instanceof TRPCError
			? error
			: new TRPCError({ code: 'INTERNAL_SERVER_ERROR', cause: error })
	if (isTrpcServerFault(trpcError.code)) countTrpcServerError()
	trpcOnError({ error: trpcError })
	if (trpcError.code !== 'INTERNAL_SERVER_ERROR') {
		return { ok: false, code: trpcError.code, message: trpcError.message }
	}
	console.error('[mcp] INTERNAL_SERVER_ERROR', {
		path,
		message: trpcError.message,
		cause: trpcError.cause,
	})
	return { ok: false, code: 'INTERNAL_SERVER_ERROR', message: INTERNAL_SERVER_ERROR_MESSAGE }
}
