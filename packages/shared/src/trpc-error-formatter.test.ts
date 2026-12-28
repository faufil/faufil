import { TRPCError } from '@trpc/server'
import { describe, expect, it, vi } from 'vitest'

import { INTERNAL_SERVER_ERROR_MESSAGE, trpcErrorFormatter } from './trpc-error-formatter'

// `errorFormatter` only ever runs on the HTTP response path (resolveResponse.ts),
// never for an in-process createCallerFactory caller — see the comment on
// `trpcErrorFormatter` in trpc-error-formatter.ts for why this calls it directly
// instead of spinning up a real request.
function format(error: TRPCError) {
	return trpcErrorFormatter({
		error,
		type: 'query',
		path: 'operation.list',
		input: undefined,
		ctx: undefined,
		shape: { message: error.message, code: -32603, data: { code: error.code, httpStatus: 500 } },
	})
}

describe('trpcErrorFormatter', () => {
	// A Drizzle/Postgres query failure reaches here as an
	// INTERNAL_SERVER_ERROR whose `.message` is the raw driver error, which can
	// embed the SQL query text plus table/column names. None of that may reach
	// the client; it's logged server-side instead.
	it('replaces an INTERNAL_SERVER_ERROR message with a fixed, neutral message', () => {
		const leakyMessage =
			'Failed query: select "operation_organizations"."operation_id" from "operation_organizations" where operation_id in ($1, $2, $3)'
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

		const shape = format(
			new TRPCError({
				code: 'INTERNAL_SERVER_ERROR',
				message: leakyMessage,
				cause: new Error(leakyMessage),
			}),
		)

		expect(shape.message).toBe(INTERNAL_SERVER_ERROR_MESSAGE)
		expect(shape.message).not.toContain('select')
		expect(shape.message).not.toContain('operation_organizations')
		// The detail isn't dropped — it's logged server-side instead of shipped to the client.
		expect(consoleError).toHaveBeenCalled()

		consoleError.mockRestore()
	})

	it('leaves a deliberately-thrown application error message untouched', () => {
		const shape = format(
			new TRPCError({ code: 'BAD_REQUEST', message: 'Cannot modify the Périmètre' }),
		)
		expect(shape.message).toBe('Cannot modify the Périmètre')
	})

	it('still maps the LAST_ADMIN cause onto shape.data (regression guard)', () => {
		const shape = format(
			new TRPCError({
				code: 'FORBIDDEN',
				message: 'last admin',
				cause: {
					code: 'LAST_ADMIN',
					organizations: [{ organizationId: 'org-1', name: 'Valley Rescue' }],
				},
			}),
		)
		expect(shape.data).toMatchObject({
			lastAdminCode: 'LAST_ADMIN',
			lastAdminOrganizations: [{ organizationId: 'org-1', name: 'Valley Rescue' }],
		})
	})
})
