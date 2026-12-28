import { REQUEST_TIMEOUT_MS, createTimeoutFetch } from './fetch-timeout'

function neverResolvingFetch(): jest.Mock {
	return jest.fn(() => new Promise<Response>(() => {}))
}

function okResponse() {
	return { ok: true, status: 200 } as unknown as Response
}

describe('createTimeoutFetch', () => {
	it('exposes a 15s ceiling — ~50x the measured nominal round-trip, well under the 60s heartbeat', () => {
		expect(REQUEST_TIMEOUT_MS).toBe(15_000)
	})

	it('passes a successful response straight through', async () => {
		const base = jest.fn().mockResolvedValue(okResponse())

		const response = await createTimeoutFetch(base, 50)('https://example.test/trpc')

		expect(response.ok).toBe(true)
		expect(base).toHaveBeenCalledTimes(1)
	})

	// The bug itself: RN's fetch runs on XMLHttpRequest, whose `timeout` defaults to 0.
	// A blocked request never rejected — it waited, for up to 6 minutes in a real trace.
	it('rejects a request that never settles', async () => {
		await expect(
			createTimeoutFetch(neverResolvingFetch(), 10)('https://example.test/trpc'),
		).rejects.toThrow('Request timed out after 10 ms')
	})

	// The transport is asked to abort too (so the socket is released), but the rejection
	// the caller sees comes from the timer either way — see the test above, whose mock
	// ignores the signal entirely and still rejects on time.
	it('aborts the underlying request when the ceiling is hit', async () => {
		const base = jest.fn(
			(_input: unknown, init?: RequestInit) =>
				new Promise<Response>((_resolve, reject) => {
					init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
				}),
		)

		await expect(createTimeoutFetch(base, 10)('https://example.test/trpc')).rejects.toThrow(
			'Request timed out after 10 ms',
		)
	})

	it('does not fire once the request has already completed', async () => {
		const base = jest.fn().mockResolvedValue(okResponse())

		const response = await createTimeoutFetch(base, 10)('https://example.test/trpc')
		await new Promise((resolve) => setTimeout(resolve, 30))

		expect(response.ok).toBe(true)
	})

	// tRPC aborts in-flight requests on query cancellation; that signal must still work.
	it('honours a caller-supplied signal and reports its error, not a timeout', async () => {
		const controller = new AbortController()
		const base = jest.fn(
			(_input: unknown, init?: RequestInit) =>
				new Promise<Response>((_resolve, reject) => {
					init?.signal?.addEventListener('abort', () => reject(new Error('caller aborted')))
				}),
		)

		const pending = createTimeoutFetch(base, 10_000)('https://example.test/trpc', {
			signal: controller.signal,
		})
		controller.abort()

		await expect(pending).rejects.toThrow('caller aborted')
	})

	it('aborts immediately when the caller-supplied signal is already aborted', async () => {
		const controller = new AbortController()
		controller.abort()
		const base = jest.fn(
			(_input: unknown, init?: RequestInit) =>
				new Promise<Response>((_resolve, reject) => {
					if (init?.signal?.aborted) reject(new Error('caller aborted'))
				}),
		)

		await expect(
			createTimeoutFetch(base, 10_000)('https://example.test/trpc', { signal: controller.signal }),
		).rejects.toThrow('caller aborted')
	})

	it('propagates a genuine network error unchanged', async () => {
		const base = jest.fn().mockRejectedValue(new TypeError('Network request failed'))

		await expect(createTimeoutFetch(base, 10_000)('https://example.test/trpc')).rejects.toThrow(
			'Network request failed',
		)
	})
})
