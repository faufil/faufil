import { fakeNativeQueue } from './fake-native.test-helpers'
import { FLUSH_INTERVAL_MS, flushPhoneMeasures, resetPhoneMeasuresFlushForTests } from './upload'

// The rows leave the phone only once the server confirmed them, at most once a minute.
let warn: jest.SpyInstance
beforeEach(() => {
	resetPhoneMeasuresFlushForTests()
	warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => warn.mockRestore())

type Input = { rows: Record<string, unknown>[] }
const seqs = (input: Input) => input.rows.map((row) => row.seq)

describe('flushPhoneMeasures', () => {
	it('sends the waiting rows and forgets them once the server answered', async () => {
		const native = fakeNativeQueue(3)
		const send = jest.fn(async (_input: Input) => ({ lastSeq: 2 }))
		await expect(flushPhoneMeasures({ native, send, now: () => 0 })).resolves.toBe(3)
		expect(seqs(send.mock.calls[0][0])).toEqual([0, 1, 2])
		expect(native.confirm).toHaveBeenCalledWith(2)
		expect(native.rows).toEqual([])
	})

	it('keeps every row when the send fails, and sends them once at the next attempt', async () => {
		// Airplane mode for 10 minutes: one row a minute, every send fails.
		const native = fakeNativeQueue()
		const offline = jest.fn(async (_input: Input) => {
			throw new TypeError('Network request failed')
		})
		for (let minute = 0; minute < 10; minute++) {
			native.push()
			await flushPhoneMeasures({ native, send: offline, now: () => minute * FLUSH_INTERVAL_MS })
		}
		expect(native.confirm).not.toHaveBeenCalled()
		expect(native.rows).toHaveLength(10)

		// The network is back: everything goes in one batch, nothing twice.
		const online = jest.fn(async (_input: Input) => ({ lastSeq: 9 }))
		await flushPhoneMeasures({ native, send: online, now: () => 10 * FLUSH_INTERVAL_MS })
		expect(online).toHaveBeenCalledTimes(1)
		expect(seqs(online.mock.calls[0][0])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
		expect(native.rows).toEqual([])
		await flushPhoneMeasures({ native, send: online, now: () => 11 * FLUSH_INTERVAL_MS })
		expect(online).toHaveBeenCalledTimes(1)
	})

	it('sends at most once a minute', async () => {
		const native = fakeNativeQueue(1)
		const send = jest.fn(async (_input: Input) => ({ lastSeq: null }))
		await flushPhoneMeasures({ native, send, now: () => 0 })
		native.push()
		await flushPhoneMeasures({ native, send, now: () => FLUSH_INTERVAL_MS - 1 })
		expect(send).toHaveBeenCalledTimes(1)
		await flushPhoneMeasures({ native, send, now: () => FLUSH_INTERVAL_MS })
		expect(send).toHaveBeenCalledTimes(2)
	})

	it('runs one flush at a time', async () => {
		const native = fakeNativeQueue(2)
		let answer: (value: unknown) => void = () => {}
		const send = jest.fn(
			(_input: Input) =>
				new Promise((resolve) => {
					answer = resolve
				}),
		)
		const first = flushPhoneMeasures({ native, send, now: () => 0 })
		const second = flushPhoneMeasures({ native, send, now: () => 2 * FLUSH_INTERVAL_MS })
		await Promise.resolve()
		answer({ lastSeq: 1 })
		await expect(Promise.all([first, second])).resolves.toEqual([2, 2])
		expect(send).toHaveBeenCalledTimes(1)
	})

	it('catches up in batches of 500 after a long time offline', async () => {
		const native = fakeNativeQueue(1_200)
		const send = jest.fn(async (_input: Input) => ({ lastSeq: null }))
		await expect(flushPhoneMeasures({ native, send, now: () => 0 })).resolves.toBe(1_200)
		expect(send.mock.calls.map(([input]) => input.rows.length)).toEqual([500, 500, 200])
		expect(native.rows).toEqual([])
	})

	it('drops a row it cannot read with its batch, without sending it', async () => {
		const native = fakeNativeQueue()
		native.push('{"seq":0, cut short')
		native.push()
		const send = jest.fn(async (_input: Input) => ({ lastSeq: 1 }))
		await flushPhoneMeasures({ native, send, now: () => 0 })
		expect(seqs(send.mock.calls[0][0])).toEqual([1])
		expect(native.rows).toEqual([])
	})

	it('drops a batch of unreadable rows without calling the server', async () => {
		const native = fakeNativeQueue()
		native.push('garbage')
		const send = jest.fn(async (_input: Input) => ({ lastSeq: null }))
		await flushPhoneMeasures({ native, send, now: () => 0 })
		expect(send).not.toHaveBeenCalled()
		expect(native.rows).toEqual([])
	})

	it('does nothing when nothing waits', async () => {
		const native = fakeNativeQueue()
		const send = jest.fn(async (_input: Input) => undefined)
		await expect(flushPhoneMeasures({ native, send, now: () => 0 })).resolves.toBe(0)
		expect(send).not.toHaveBeenCalled()
		expect(native.confirm).not.toHaveBeenCalled()
	})
})
