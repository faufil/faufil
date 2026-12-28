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
			removeItem: jest.fn((key: string) => {
				delete store[key]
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
	removeItem: jest.Mock
	__clear: () => void
}

import {
	loadActiveAssignment,
	persistActiveAssignment,
	resolveAssignmentHeld,
} from './active-assignment'

beforeEach(() => {
	mockedStorage.__clear()
	jest.clearAllMocks()
})

describe('active assignment persistence', () => {
	it('is null until something is persisted', async () => {
		expect(await loadActiveAssignment()).toBeNull()
	})

	it('persists and reloads the currently held assignment', async () => {
		await persistActiveAssignment({ operationId: 'op-1', assetId: 'asset-1' })
		expect(await loadActiveAssignment()).toEqual({ operationId: 'op-1', assetId: 'asset-1' })
	})

	it('clears the persisted value when set back to null — the Assignment ended', async () => {
		await persistActiveAssignment({ operationId: 'op-1', assetId: 'asset-1' })
		await persistActiveAssignment(null)
		expect(await loadActiveAssignment()).toBeNull()
	})

	it('returns null if AsyncStorage rejects', async () => {
		mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))
		expect(await loadActiveAssignment()).toBeNull()
	})
})

describe('resolveAssignmentHeld', () => {
	it('trusts a live Assignment the instant it is present, even mid-refetch', () => {
		expect(
			resolveAssignmentHeld({
				liveAssignment: { id: 'a-1' },
				confirmedAbsent: false,
				hasPersistedAssignment: false,
			}),
		).toBe(true)
	})

	it('trusts a confirmed live absence over the local fallback', () => {
		expect(
			resolveAssignmentHeld({
				liveAssignment: null,
				confirmedAbsent: true,
				hasPersistedAssignment: true,
			}),
		).toBe(false)
	})

	// The exact case this fixes: offline, `assignment.myCurrent` is paused — never
	// resolved, so `isAssignmentConfirmedAbsent` never fires — so the local record is
	// what MainTabs must gate on. Also covers the refetch trap one level up: an
	// invalidation-driven refetch (live null, not yet confirmed absent either) still
	// gives the local fallback a say, rather than reading as "no Moyen".
	it('falls back to the local record while the live query has neither an answer nor a confirmed absence', () => {
		expect(
			resolveAssignmentHeld({
				liveAssignment: undefined,
				confirmedAbsent: false,
				hasPersistedAssignment: true,
			}),
		).toBe(true)
		expect(
			resolveAssignmentHeld({
				liveAssignment: undefined,
				confirmedAbsent: false,
				hasPersistedAssignment: false,
			}),
		).toBe(false)
	})

	// Callers are responsible for scoping `hasPersistedAssignment` to the current
	// Operation before calling this (see the field's own doc comment) — nothing to
	// assert here beyond the plain `false` case already covered above.
})
