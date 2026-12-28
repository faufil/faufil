import { createRequestPacer } from './request-pacer'

function clock(start = 0) {
	let at = start
	return {
		now: () => at,
		advance: (ms: number) => {
			at += ms
		},
	}
}

describe('createRequestPacer', () => {
	it('runs at most twice for a fix every second over a minute, at a 30 s interval', async () => {
		const time = clock()
		const pacer = createRequestPacer(30_000, time.now)
		const request = jest.fn(async () => 'ok')
		for (let second = 0; second < 60; second++) {
			await pacer.run(request)
			time.advance(1000)
		}
		expect(request).toHaveBeenCalledTimes(2)
	})

	it('never starts a second request while one is waiting for the network', async () => {
		const time = clock()
		const pacer = createRequestPacer(30_000, time.now)
		const request = jest.fn(() => new Promise<never>(() => {}))
		for (let second = 0; second < 120; second++) {
			void pacer.run(request)
			time.advance(1000)
		}
		expect(request).toHaveBeenCalledTimes(1)
	})

	it("resolves to the request's answer, and to null when none is due", async () => {
		const time = clock()
		const pacer = createRequestPacer(30_000, time.now)
		await expect(pacer.run(async () => 42)).resolves.toEqual({ value: 42 })
		await expect(pacer.run(async () => 43)).resolves.toBeNull()
	})

	it('counts a failed request as an attempt', async () => {
		const time = clock()
		const pacer = createRequestPacer(30_000, time.now)
		await expect(pacer.run(() => Promise.reject(new Error('offline')))).rejects.toThrow('offline')
		const request = jest.fn(async () => 'ok')
		await pacer.run(request)
		expect(request).not.toHaveBeenCalled()
		time.advance(30_000)
		await pacer.run(request)
		expect(request).toHaveBeenCalledTimes(1)
	})

	it('runs again at once when the clock goes backwards', async () => {
		const time = clock(100_000)
		const pacer = createRequestPacer(30_000, time.now)
		await pacer.run(async () => 'first')
		time.advance(-60_000)
		const request = jest.fn(async () => 'ok')
		await pacer.run(request)
		expect(request).toHaveBeenCalledTimes(1)
	})
})
