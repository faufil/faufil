import AsyncStorage from '@react-native-async-storage/async-storage'

import {
	isFieldDebugLoggingEnabled,
	loadStoredFieldDebugLogging,
	persistFieldDebugLogging,
	readFieldDebugPreference,
	resolveFieldDebugLogging,
	setFieldDebugLoggingEnabled,
} from './field-debug'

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
			// not part of AsyncStorage's real API (same precedent as
			// map-preferences.test.ts).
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
	setFieldDebugLoggingEnabled(false)
})

describe('field debug logging persistence', () => {
	// Reversed from the original opt-in default. A diagnostic that has to be
	// switched on in advance is never on when it matters; see field-debug.ts.
	it('defaults to ON when nothing has been stored yet', async () => {
		expect(await loadStoredFieldDebugLogging()).toBe(true)
	})

	it('persists and reloads an explicit opt-in', async () => {
		await persistFieldDebugLogging(true)
		expect(await loadStoredFieldDebugLogging()).toBe(true)
	})

	it('persists false again once turned back off', async () => {
		await persistFieldDebugLogging(true)
		await persistFieldDebugLogging(false)
		expect(await loadStoredFieldDebugLogging()).toBe(false)
	})

	// Falls back to the default, not to off: a tester whose storage is broken is
	// exactly the tester whose device is worth logging.
	it('falls back to the default if AsyncStorage itself rejects', async () => {
		mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))
		expect(await loadStoredFieldDebugLogging()).toBe(true)
	})
})

describe('field debug logging in-memory flag', () => {
	it('defaults to disabled', () => {
		expect(isFieldDebugLoggingEnabled()).toBe(false)
	})

	it('reflects the most recent setFieldDebugLoggingEnabled call', () => {
		setFieldDebugLoggingEnabled(true)
		expect(isFieldDebugLoggingEnabled()).toBe(true)

		setFieldDebugLoggingEnabled(false)
		expect(isFieldDebugLoggingEnabled()).toBe(false)
	})
})

// The default flips to ON. The one outcome this must not produce is
// silently re-enabling the feature for a tester who deliberately turned it off, so
// "never set" and "explicitly disabled" have to stay distinguishable.
describe('field debug logging default', () => {
	it('is ON when the tester has never touched the setting', () => {
		expect(resolveFieldDebugLogging(null)).toBe(true)
	})

	// The criterion the ticket calls out by name.
	it('stays OFF for a tester who explicitly disabled it', () => {
		expect(resolveFieldDebugLogging('false')).toBe(false)
	})

	it('stays ON for a tester who explicitly enabled it', () => {
		expect(resolveFieldDebugLogging('true')).toBe(true)
	})

	it('reads the three states apart', () => {
		expect(readFieldDebugPreference(null)).toBe('unset')
		expect(readFieldDebugPreference('true')).toBe('enabled')
		expect(readFieldDebugPreference('false')).toBe('disabled')
	})

	// A value from some other/older encoding is not a choice; the default answers.
	it('treats an unrecognised stored value as no choice at all', () => {
		expect(readFieldDebugPreference('yes')).toBe('unset')
		expect(resolveFieldDebugLogging('yes')).toBe(true)
	})

	it('loads the default on a fresh install', async () => {
		mockedStorage.__clear()
		await expect(loadStoredFieldDebugLogging()).resolves.toBe(true)
	})

	// End to end through storage: disable, then reload as a later app launch would.
	it('honours a persisted opt-out across a reload', async () => {
		mockedStorage.__clear()
		await persistFieldDebugLogging(false)
		await expect(loadStoredFieldDebugLogging()).resolves.toBe(false)
	})

	// A tester whose storage is broken is exactly the one worth logging.
	it('falls back to the default when storage throws', async () => {
		mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))
		await expect(loadStoredFieldDebugLogging()).resolves.toBe(true)
	})
})
