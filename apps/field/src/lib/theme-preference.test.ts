import AsyncStorage from '@react-native-async-storage/async-storage'

import {
	loadStoredThemePreference,
	nativeColorScheme,
	persistThemePreference,
	resolveColorScheme,
} from './theme-preference'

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
			__clear: () => {
				store = {}
			},
		},
	}
})

const mockedStorage = AsyncStorage as unknown as { getItem: jest.Mock; __clear: () => void }

beforeEach(() => mockedStorage.__clear())

describe('theme preference', () => {
	it('starts on « Système »', async () => {
		expect(await loadStoredThemePreference()).toBe('system')
	})

	it('reads back what was chosen, as after a restart', async () => {
		await persistThemePreference('dark')
		expect(await loadStoredThemePreference()).toBe('dark')
	})

	it('falls back to « Système » on an unknown value or a failed read', async () => {
		await AsyncStorage.setItem('faufil-field-theme', 'sepia')
		expect(await loadStoredThemePreference()).toBe('system')
		mockedStorage.getItem.mockRejectedValueOnce(new Error('disk'))
		expect(await loadStoredThemePreference()).toBe('system')
	})

	it('« Système » follows the phone, the other two ignore it', () => {
		expect(resolveColorScheme('system', 'dark')).toBe('dark')
		expect(resolveColorScheme('system', 'light')).toBe('light')
		expect(resolveColorScheme('system', null)).toBe('light')
		expect(resolveColorScheme('light', 'dark')).toBe('light')
		expect(resolveColorScheme('dark', 'light')).toBe('dark')
	})

	it('hands native components the forced scheme, or none for « Système »', () => {
		expect(nativeColorScheme('system')).toBe('unspecified')
		expect(nativeColorScheme('light')).toBe('light')
		expect(nativeColorScheme('dark')).toBe('dark')
	})
})
