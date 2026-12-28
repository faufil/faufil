// A process Android relaunches without UI (headless task, FCM handler) never runs
// the bootstrap load, and the first line it wrote used to replace the whole persisted log.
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

const mockedStorage = AsyncStorage as unknown as { getItem: jest.Mock; __clear: () => void }

import {
	__resetDiagnosticLogForTests,
	flushDiagnosticLogPersistence,
	getDiagnosticLogEntries,
	loadPersistedDiagnosticLog,
	logDiagnosticEvent,
} from './diagnostic-log'

beforeEach(async () => {
	await flushDiagnosticLogPersistence()
	mockedStorage.__clear()
	jest.clearAllMocks()
	__resetDiagnosticLogForTests()
})

describe('diagnostic log written before any explicit load', () => {
	it('appends to the persisted log', async () => {
		logDiagnosticEvent('info', 'previous process 1')
		logDiagnosticEvent('info', 'previous process 2')
		await flushDiagnosticLogPersistence()
		__resetDiagnosticLogForTests()

		logDiagnosticEvent('error', 'headless line')
		await flushDiagnosticLogPersistence()

		__resetDiagnosticLogForTests()
		await loadPersistedDiagnosticLog()
		expect(getDiagnosticLogEntries(24).map(({ seq, message }) => ({ seq, message }))).toEqual([
			{ seq: 1, message: 'previous process 1' },
			{ seq: 2, message: 'previous process 2' },
			{ seq: 3, message: 'headless line' },
		])
	})

	it('reads storage only once when the load and a write race each other', async () => {
		const loadPromise = loadPersistedDiagnosticLog()
		logDiagnosticEvent('info', 'raced')
		await loadPromise
		await flushDiagnosticLogPersistence()

		expect(mockedStorage.getItem).toHaveBeenCalledTimes(1)
	})
})
