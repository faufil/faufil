import { createElement } from 'react'
import { AppState, type AppStateStatus } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

let mockAcceptedListener: ((at: Date) => void) | null = null
jest.mock('../lib/location', () => ({
	locationProvider: {
		onReportAccepted: (listener: (at: Date) => void) => {
			mockAcceptedListener = listener
			return () => {}
		},
	},
}))
const mockLoadLastReportedAt = jest.fn()
jest.mock('../lib/last-report', () => ({
	loadLastReportedAt: (...args: unknown[]) => mockLoadLastReportedAt(...args),
	lastReportAcceptedThisLaunch: () => null,
}))

import { useLastReport } from './useLastReport'

let appStateListener: ((state: AppStateStatus) => void) | null = null
beforeEach(() => {
	jest.clearAllMocks()
	mockAcceptedListener = null
	jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
		appStateListener = listener as (state: AppStateStatus) => void
		return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>
	})
})

async function mount() {
	const seen: ReturnType<typeof useLastReport>[] = []
	function Probe() {
		seen.push(useLastReport('op-1'))
		return null
	}
	await act(async () => {
		TestRenderer.create(createElement(Probe))
	})
	return seen
}

const EARLY = new Date('2026-12-29T12:18:00.000Z')
const LATE = new Date('2026-12-29T20:56:00.000Z')

test('a send accepted while the screen did not exist shows on return to the foreground', async () => {
	mockLoadLastReportedAt.mockResolvedValue(EARLY)
	const seen = await mount()
	act(() => mockAcceptedListener?.(EARLY))

	// Written by the headless task meanwhile.
	mockLoadLastReportedAt.mockResolvedValue(LATE)
	await act(async () => appStateListener?.('active'))

	expect(seen.at(-1)).toEqual({ lastReportedAt: LATE, hasSentSinceLaunch: true })
})

test('a newer send in memory wins over an older stored one', async () => {
	mockLoadLastReportedAt.mockResolvedValue(EARLY)
	const seen = await mount()
	act(() => mockAcceptedListener?.(LATE))

	expect(seen.at(-1)?.lastReportedAt).toEqual(LATE)
})

test('going to the background does not read storage again', async () => {
	mockLoadLastReportedAt.mockResolvedValue(EARLY)
	await mount()
	await act(async () => appStateListener?.('background'))

	expect(mockLoadLastReportedAt).toHaveBeenCalledTimes(1)
})
