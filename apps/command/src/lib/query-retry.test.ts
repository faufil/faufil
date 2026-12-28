import { TRPCClientError } from '@trpc/client'
import { describe, expect, it } from 'vitest'

import { shouldRetryQuery } from './query-retry'

function trpcError(code: string) {
	return new TRPCClientError('failed', {
		result: { error: { code: -32600, message: 'failed', data: { code } } } as never,
	})
}

describe('shouldRetryQuery', () => {
	it.each(['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND'])('never retries %s', (code) => {
		expect(shouldRetryQuery(0, trpcError(code))).toBe(false)
	})

	it('retries a network failure three times, then stops', () => {
		const error = new TypeError('Failed to fetch')
		expect(shouldRetryQuery(0, error)).toBe(true)
		expect(shouldRetryQuery(2, error)).toBe(true)
		expect(shouldRetryQuery(3, error)).toBe(false)
	})

	it('retries a server error it does not branch on', () => {
		expect(shouldRetryQuery(0, trpcError('INTERNAL_SERVER_ERROR'))).toBe(true)
	})
})
