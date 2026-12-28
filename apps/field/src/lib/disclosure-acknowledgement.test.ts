import AsyncStorage from '@react-native-async-storage/async-storage'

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

const mockedStorage = AsyncStorage as unknown as {
	getItem: jest.Mock
	setItem: jest.Mock
	__clear: () => void
}

import {
	loadDisclosureAcknowledged,
	persistDisclosureAcknowledged,
} from './disclosure-acknowledgement'

beforeEach(() => {
	mockedStorage.__clear()
	jest.clearAllMocks()
})

describe('disclosure acknowledgment persistence', () => {
	it.each(['location', 'notifications'] as const)(
		'%s defaults to not acknowledged until persisted',
		async (kind) => {
			expect(await loadDisclosureAcknowledged(kind)).toBe(false)
		},
	)

	it.each(['location', 'notifications'] as const)(
		'%s persists and reloads the acknowledgment',
		async (kind) => {
			await persistDisclosureAcknowledged(kind)
			expect(await loadDisclosureAcknowledged(kind)).toBe(true)
		},
	)

	it.each(['location', 'notifications'] as const)(
		'%s defaults to not acknowledged if AsyncStorage rejects',
		async (kind) => {
			mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))
			expect(await loadDisclosureAcknowledged(kind)).toBe(false)
		},
	)

	// Acknowledging one kind must never flip the other: the two disclosures are
	// independent facts, distinct AsyncStorage keys, and this is the regression a shared
	// "one flag for everything" implementation would introduce.
	it('acknowledging one kind does not acknowledge the other', async () => {
		await persistDisclosureAcknowledged('location')
		expect(await loadDisclosureAcknowledged('location')).toBe(true)
		expect(await loadDisclosureAcknowledged('notifications')).toBe(false)
	})

	// The module was generalized from a position-only `location-disclosure.ts`
	// whose sole storage key was this exact literal. A device that acknowledged
	// before the generalization must still read as acknowledged after it, or every
	// existing tester would see the position disclosure again for no reason.
	it('reads a device that acknowledged under the pre-existing location key as acknowledged', async () => {
		await mockedStorage.setItem('faufil-field-location-disclosure-acknowledged', 'true')
		expect(await loadDisclosureAcknowledged('location')).toBe(true)
	})
})
