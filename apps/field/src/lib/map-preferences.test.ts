import AsyncStorage from '@react-native-async-storage/async-storage'

import {
	loadStoredMapStyleId,
	loadStoredShowMoyenLabels,
	loadStoredShowPoiLabels,
	persistMapStyleId,
	persistShowMoyenLabels,
	persistShowPoiLabels,
} from './map-preferences'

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

describe('map style persistence', () => {
	// Null, not a default: the default depends on the server profile.
	it('reads null when nothing has been stored yet', async () => {
		expect(await loadStoredMapStyleId()).toBeNull()
	})

	it('persists and reloads a chosen style', async () => {
		await persistMapStyleId('satellite')
		expect(await loadStoredMapStyleId()).toBe('satellite')
	})

	it('reads null for an unrecognized stored value', async () => {
		mockedStorage.getItem.mockResolvedValueOnce('not-a-real-style')
		expect(await loadStoredMapStyleId()).toBeNull()
	})

	it('reads null if AsyncStorage itself rejects', async () => {
		mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))
		expect(await loadStoredMapStyleId()).toBeNull()
	})
})

describe('Moyen name label toggle persistence', () => {
	it('defaults to shown when nothing has been stored yet', async () => {
		expect(await loadStoredShowMoyenLabels()).toBe(true)
	})

	it('persists false once explicitly turned off', async () => {
		await persistShowMoyenLabels(false)
		expect(await loadStoredShowMoyenLabels()).toBe(false)
	})

	it('persists true again once turned back on', async () => {
		await persistShowMoyenLabels(false)
		await persistShowMoyenLabels(true)
		expect(await loadStoredShowMoyenLabels()).toBe(true)
	})
})

describe('POI name label toggle persistence', () => {
	it('defaults to shown when nothing has been stored yet', async () => {
		expect(await loadStoredShowPoiLabels()).toBe(true)
	})

	it('persists false once explicitly turned off', async () => {
		await persistShowPoiLabels(false)
		expect(await loadStoredShowPoiLabels()).toBe(false)
	})

	it('is independent from the Moyen label toggle', async () => {
		await persistShowMoyenLabels(false)
		expect(await loadStoredShowPoiLabels()).toBe(true)
	})
})
