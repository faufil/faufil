// What an Agent receives when a procedure fails, and what the server keeps of it.
// Sentry runs with a neutral transport and the production `beforeSend`, as in
// `monitoring.sql-values.test.ts`: the test reads what would go to GlitchTip.
import { DrizzleQueryError } from '@faufil/db'
import { INTERNAL_SERVER_ERROR_MESSAGE } from '@faufil/shared'
import * as Sentry from '@sentry/hono/node'
import type { ErrorEvent } from '@sentry/node'
import { TRPCError } from '@trpc/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { scrubEvent } from '../monitoring'
import { requestWindow } from '../navis-metrics-collector'
import { callFailure } from './call-failure'

const QUERY = 'delete from "operations" where "operations"."id" = $1'
// Assembled at run time: ContextLines attaches source lines, a literal would match itself.
const SECRET_INPUT = ['entrée', 'confidentielle'].join('-')

const captured: ErrorEvent[] = []

beforeAll(() => {
	Sentry.init({
		dsn: 'https://key@example.ingest.de.sentry.io/1',
		tracesSampleRate: 0,
		sendDefaultPii: false,
		transport: () => ({
			send: () => Promise.resolve({}),
			flush: () => Promise.resolve(true),
		}),
		beforeSend: (event) => {
			const scrubbed = scrubEvent(event)
			captured.push(scrubbed)
			return scrubbed
		},
	})
})

afterAll(async () => {
	await Sentry.close()
})

let consoleError: ReturnType<typeof vi.spyOn>

beforeEach(async () => {
	// An event of the previous test may still be in the queue.
	await Sentry.flush(2000)
	captured.length = 0
	requestWindow.drain()
	consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
	consoleError.mockRestore()
})

function failedQuery(): TRPCError {
	const cause = new DrizzleQueryError(QUERY, [SECRET_INPUT])
	// What `createCaller` throws for a driver error: the SQL becomes the message.
	return new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: cause.message, cause })
}

async function sentEvents(): Promise<ErrorEvent[]> {
	await Sentry.flush(2000)
	return captured
}

describe('callFailure', () => {
	it('answers a fixed message for an INTERNAL_SERVER_ERROR, never the SQL', () => {
		const result = callFailure('operation.delete', failedQuery())

		expect(result).toEqual({
			ok: false,
			code: 'INTERNAL_SERVER_ERROR',
			message: INTERNAL_SERVER_ERROR_MESSAGE,
		})
		expect(JSON.stringify(result)).not.toMatch(/Failed query|delete from/)
	})

	it('reports it to GlitchTip, counts it and logs its cause with the path, not the input', async () => {
		callFailure('operation.delete', failedQuery())

		const events = await sentEvents()
		expect(events).toHaveLength(1)
		expect(JSON.stringify(events[0])).not.toContain(SECRET_INPUT)
		expect(requestWindow.drain().errors5xx).toBe(1)
		expect(consoleError).toHaveBeenCalledTimes(1)
		const [label, detail] = consoleError.mock.calls[0] as [string, Record<string, unknown>]
		expect(label).toBe('[mcp] INTERNAL_SERVER_ERROR')
		expect(detail.path).toBe('operation.delete')
		expect(detail.cause).toBeInstanceOf(DrizzleQueryError)
		expect(detail).not.toHaveProperty('input')
	})

	it('treats an error that is not a TRPCError as an INTERNAL_SERVER_ERROR', async () => {
		const result = callFailure('poiType.delete', new Error('Failed query: delete from "poi_types"'))

		expect(result).toEqual({
			ok: false,
			code: 'INTERNAL_SERVER_ERROR',
			message: INTERNAL_SERVER_ERROR_MESSAGE,
		})
		expect(await sentEvents()).toHaveLength(1)
		expect(requestWindow.drain().errors5xx).toBe(1)
	})

	it.each(['FORBIDDEN', 'NOT_FOUND', 'BAD_REQUEST', 'CONFLICT'] as const)(
		'keeps the message of an expected %s and reports nothing',
		async (code) => {
			const result = callFailure('asset.update', new TRPCError({ code, message: 'Raison lisible' }))

			expect(result).toEqual({ ok: false, code, message: 'Raison lisible' })
			expect(await sentEvents()).toHaveLength(0)
			expect(requestWindow.drain().errors5xx).toBe(0)
			expect(consoleError).not.toHaveBeenCalled()
		},
	)
})
