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
	loadActiveOperationId,
	loadActiveOperationName,
	persistActiveOperationId,
	persistActiveOperationName,
} from './active-operation'

beforeEach(() => {
	mockedStorage.__clear()
	jest.clearAllMocks()
})

describe('active operation id persistence', () => {
	it('is null until something is persisted', async () => {
		expect(await loadActiveOperationId()).toBeNull()
	})

	it('persists and reloads the currently tracked operationId', async () => {
		await persistActiveOperationId('op-1')
		expect(await loadActiveOperationId()).toBe('op-1')
	})

	it('clears the persisted value when set back to null — tracking has stopped', async () => {
		await persistActiveOperationId('op-1')
		await persistActiveOperationId(null)
		expect(await loadActiveOperationId()).toBeNull()
	})

	it('returns null if AsyncStorage rejects', async () => {
		mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))
		expect(await loadActiveOperationId()).toBeNull()
	})
})

// Written in the same effect as the id above (usePositionTracking.ts),
// but in its own AsyncStorage key: OperationPickerScreen's offline resume card needs a
// name to show, not a bare id to navigate to blind.
describe('active operation name persistence', () => {
	it('is null until something is persisted', async () => {
		expect(await loadActiveOperationName()).toBeNull()
	})

	it('persists and reloads the currently tracked operation name', async () => {
		await persistActiveOperationName('Recherche vallon Nord')
		expect(await loadActiveOperationName()).toBe('Recherche vallon Nord')
	})

	it('clears the persisted name when set back to null — tracking has stopped', async () => {
		await persistActiveOperationName('Recherche vallon Nord')
		await persistActiveOperationName(null)
		expect(await loadActiveOperationName()).toBeNull()
	})

	it('returns null if AsyncStorage rejects', async () => {
		mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))
		expect(await loadActiveOperationName()).toBeNull()
	})
})
