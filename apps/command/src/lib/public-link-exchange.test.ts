import { afterEach, describe, expect, it, vi } from 'vitest'

import { exchangePublicLink } from './public-link-exchange'

function mockFetch(response: { ok: boolean; body?: unknown; rejects?: boolean }) {
	return vi.fn(async () => {
		if (response.rejects) throw new TypeError('Failed to fetch')
		return {
			ok: response.ok,
			json: async () => response.body,
		} as Response
	})
}

describe('exchangePublicLink', () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it('reports ok on a successful exchange', async () => {
		vi.stubGlobal('fetch', mockFetch({ ok: true, body: { status: 'ok' } }))

		const result = await exchangePublicLink('op-1', 'secret')

		expect(result).toEqual({ status: 'ok' })
	})

	it('surfaces the server error code on a 403', async () => {
		vi.stubGlobal('fetch', mockFetch({ ok: false, body: { error: 'INVALID_LINK' } }))

		const result = await exchangePublicLink('op-1', 'wrong-secret')

		expect(result).toEqual({ status: 'error', code: 'INVALID_LINK' })
	})

	it('surfaces RATE_LIMITED and OPERATION_CLOSED distinctly', async () => {
		vi.stubGlobal('fetch', mockFetch({ ok: false, body: { error: 'RATE_LIMITED' } }))
		expect(await exchangePublicLink('op-1', 's')).toEqual({
			status: 'error',
			code: 'RATE_LIMITED',
		})

		vi.stubGlobal('fetch', mockFetch({ ok: false, body: { error: 'OPERATION_CLOSED' } }))
		expect(await exchangePublicLink('op-1', 's')).toEqual({
			status: 'error',
			code: 'OPERATION_CLOSED',
		})
	})

	it('falls back to EXCHANGE_FAILED on an unrecognized or missing error code', async () => {
		vi.stubGlobal('fetch', mockFetch({ ok: false, body: {} }))
		expect(await exchangePublicLink('op-1', 's')).toEqual({
			status: 'error',
			code: 'EXCHANGE_FAILED',
		})

		vi.stubGlobal('fetch', mockFetch({ ok: false, body: null }))
		expect(await exchangePublicLink('op-1', 's')).toEqual({
			status: 'error',
			code: 'EXCHANGE_FAILED',
		})
	})

	it('reports NETWORK_ERROR when the request never reaches the server', async () => {
		vi.stubGlobal('fetch', mockFetch({ ok: false, rejects: true }))

		const result = await exchangePublicLink('op-1', 's')

		expect(result).toEqual({ status: 'error', code: 'NETWORK_ERROR' })
	})
})
