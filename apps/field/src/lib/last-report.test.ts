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
	setItem: jest.Mock
	removeItem: jest.Mock
	__clear: () => void
}

import { persistActiveOperationId } from './active-operation'
import {
	lastReportAcceptedThisLaunch,
	loadLastReportedAt,
	persistLastReportedAt,
	resetLastReportForTests,
} from './last-report'
import { WIPED_STORAGE_KEYS } from './local-wipe-storage-keys'

const AT = new Date('2026-12-22T09:00:00.000Z')

beforeEach(() => {
	mockedStorage.__clear()
	resetLastReportForTests()
	jest.clearAllMocks()
})

describe('last report', () => {
	it('reads back a send for the Operation it was made for', async () => {
		await persistActiveOperationId('op-1')
		await persistLastReportedAt(AT)
		expect(await loadLastReportedAt('op-1')).toEqual(AT)
	})

	it('ignores a send stored for another Operation', async () => {
		await persistActiveOperationId('op-1')
		await persistLastReportedAt(AT)
		expect(await loadLastReportedAt('op-2')).toBeNull()
	})

	it('ignores a legacy value written without an Operation', async () => {
		await AsyncStorage.setItem('faufil-field-last-reported-at', AT.toISOString())
		expect(await loadLastReportedAt('op-1')).toBeNull()
	})

	it('without an Operation, reads for the one this phone tracks (Operation list)', async () => {
		await persistActiveOperationId('op-1')
		await persistLastReportedAt(AT)
		expect(await loadLastReportedAt()).toEqual(AT)
		await persistActiveOperationId('op-2')
		expect(await loadLastReportedAt()).toBeNull()
		await persistActiveOperationId(null)
		expect(await loadLastReportedAt()).toBeNull()
	})

	it('reads nothing when no send is stored', async () => {
		expect(await loadLastReportedAt('op-1')).toBeNull()
	})

	it('writes nothing when no Operation is active', async () => {
		await persistLastReportedAt(AT)
		expect(mockedStorage.setItem).not.toHaveBeenCalled()
		expect(lastReportAcceptedThisLaunch('op-1')).toBeNull()
	})

	it('remembers what this process saw accepted, for that Operation only', async () => {
		await persistActiveOperationId('op-1')
		expect(lastReportAcceptedThisLaunch('op-1')).toBeNull()
		await persistLastReportedAt(AT)
		expect(lastReportAcceptedThisLaunch('op-1')).toEqual(AT)
		expect(lastReportAcceptedThisLaunch('op-2')).toBeNull()
	})

	it('a relaunch forgets the in-process send but keeps the stored one', async () => {
		await persistActiveOperationId('op-1')
		await persistLastReportedAt(AT)
		resetLastReportForTests()
		expect(lastReportAcceptedThisLaunch('op-1')).toBeNull()
		expect(await loadLastReportedAt('op-1')).toEqual(AT)
	})

	it('stays under a key the local wipe erases', () => {
		expect(WIPED_STORAGE_KEYS).toContain('faufil-field-last-reported-at')
	})
})
