import AsyncStorage from '@react-native-async-storage/async-storage'

import { DEFAULT_LANGUAGE, loadStoredLanguage, persistLanguage } from './language'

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
jest.mock('./device-language', () => ({ resolveDeviceLanguage: jest.fn(() => 'fr') }))

const mockedStorage = AsyncStorage as unknown as {
	getItem: jest.Mock
	setItem: jest.Mock
	__clear: () => void
}

beforeEach(() => {
	mockedStorage.__clear()
	jest.clearAllMocks()
})

describe('loadStoredLanguage', () => {
	it('resolves to the device locale when nothing has been stored yet', async () => {
		jest.requireMock('./device-language').resolveDeviceLanguage.mockReturnValueOnce('en')
		const language = await loadStoredLanguage()

		expect(language).toBe('en')
	})

	it('returns the previously persisted language', async () => {
		await persistLanguage('en')

		const language = await loadStoredLanguage()

		expect(language).toBe('en')
	})

	it('falls back to the device locale for a corrupted/unexpected stored value rather than throwing', async () => {
		mockedStorage.getItem.mockResolvedValueOnce('not-a-real-language')

		const language = await loadStoredLanguage()

		expect(language).toBe(DEFAULT_LANGUAGE)
	})

	it('falls back to the device locale if AsyncStorage itself rejects', async () => {
		mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))

		const language = await loadStoredLanguage()

		expect(language).toBe('fr')
	})
})

describe('persistLanguage', () => {
	it('writes the chosen language so a later loadStoredLanguage() call sees it', async () => {
		await persistLanguage('en')

		expect(mockedStorage.setItem).toHaveBeenCalledWith('faufil-field-language', 'en')
	})
})
