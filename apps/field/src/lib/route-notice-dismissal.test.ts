import AsyncStorage from '@react-native-async-storage/async-storage'

import { dismissRouteNotice, loadRouteNoticeDismissed } from './route-notice-dismissal'

jest.mock('@react-native-async-storage/async-storage', () => {
	let store: Record<string, string> = {}
	return {
		__esModule: true,
		default: {
			getItem: jest.fn((key: string) => Promise.resolve(store[key] ?? null)),
			setItem: jest.fn((key: string, value: string) => {
				store[key] = value
				return Promise.resolve()
			}),
			// Test-only escape hatch to reset the in-memory store between tests —
			// not part of AsyncStorage's real API.
			__clear: () => {
				store = {}
			},
		},
	}
})

const mockedStorage = AsyncStorage as unknown as {
	getItem: jest.Mock
	setItem: jest.Mock
	__clear: () => void
}

beforeEach(() => {
	mockedStorage.__clear()
	jest.clearAllMocks()
})

describe('loadRouteNoticeDismissed', () => {
	it('defaults to not dismissed when nothing has been stored yet', async () => {
		expect(await loadRouteNoticeDismissed()).toBe(false)
	})

	it('returns true once dismissRouteNotice() has been called', async () => {
		await dismissRouteNotice()

		expect(await loadRouteNoticeDismissed()).toBe(true)
	})

	it('falls back to not dismissed for a corrupted/unexpected stored value rather than throwing', async () => {
		mockedStorage.getItem.mockResolvedValueOnce('not-a-real-flag')

		expect(await loadRouteNoticeDismissed()).toBe(false)
	})

	it('falls back to not dismissed if AsyncStorage itself rejects', async () => {
		mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))

		expect(await loadRouteNoticeDismissed()).toBe(false)
	})
})

describe('dismissRouteNotice', () => {
	it('persists the dismissal so a later loadRouteNoticeDismissed() call sees it', async () => {
		await dismissRouteNotice()

		expect(mockedStorage.setItem).toHaveBeenCalledWith(
			'faufil-field-route-notice-dismissed',
			'true',
		)
	})
})
