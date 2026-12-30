import { STATUS_WAIT_MS, operationOpenedShows } from './operation-opened'

const opened = { code: 'OPERATION_OPENED', operationId: 'op-1' }

describe('operationOpenedShows', () => {
	it('shows when the Operation is open and another one, or none, is on screen', async () => {
		const status = async () => 'ACTIVE'
		expect(await operationOpenedShows(opened, { onScreen: () => 'op-2', status })).toBe(true)
		expect(await operationOpenedShows(opened, { onScreen: () => null, status })).toBe(true)
	})

	it('shows nothing when the app already shows this Operation', async () => {
		const status = jest.fn(async () => 'ACTIVE')
		expect(await operationOpenedShows(opened, { onScreen: () => 'op-1', status })).toBe(false)
		expect(status).not.toHaveBeenCalled()
	})

	it.each(['CLOSED', 'PREPARING', 'GONE'])(
		'shows nothing once the Operation is %s',
		async (now) => {
			expect(await operationOpenedShows(opened, { status: async () => now })).toBe(false)
		},
	)

	it('shows without an answer: no network, signed out, or too slow', async () => {
		const failing = async (): Promise<string> => {
			throw new Error('offline')
		}
		expect(await operationOpenedShows(opened, { status: failing })).toBe(true)
		expect(await operationOpenedShows(opened, undefined)).toBe(true)

		jest.useFakeTimers()
		try {
			const pending = operationOpenedShows(opened, { status: () => new Promise(() => {}) })
			jest.advanceTimersByTime(STATUS_WAIT_MS)
			expect(await pending).toBe(true)
		} finally {
			jest.useRealTimers()
		}
	})

	it('leaves every other notification alone', async () => {
		const other = { code: 'MESSAGE_SENT', operationId: 'op-1' }
		expect(await operationOpenedShows(other, { onScreen: () => 'op-1' })).toBe(true)
	})
})
