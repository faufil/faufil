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
			// Test-only escape hatch (same precedent as field-debug.test.ts).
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
	MAX_DIAGNOSTIC_LOG_ENTRIES,
	__resetDiagnosticLogForTests,
	createDiagnosticLoggingFetch,
	flushDiagnosticLogPersistence,
	formatDiagnosticLog,
	getDiagnosticLogEntries,
	getDiagnosticLogEntriesSince,
	getLatestDiagnosticLogSeq,
	installConsoleLogging,
	installGlobalErrorLogging,
	loadPersistedDiagnosticLog,
	logDiagnosticEvent,
} from './diagnostic-log'

beforeEach(async () => {
	// A write left pending by the previous test would load into this one's state.
	await flushDiagnosticLogPersistence()
	mockedStorage.__clear()
	jest.clearAllMocks()
	__resetDiagnosticLogForTests()
})

describe('logDiagnosticEvent / getDiagnosticLogEntries', () => {
	it('returns entries logged within the requested window', () => {
		jest.spyOn(Date, 'now').mockReturnValue(new Date('2026-07-30T12:00:00Z').getTime())
		logDiagnosticEvent('error', 'inside the window')
		expect(getDiagnosticLogEntries(2)).toEqual([
			{
				seq: 1,
				timestamp: new Date('2026-07-30T12:00:00Z').getTime(),
				level: 'error',
				message: 'inside the window',
			},
		])
		jest.spyOn(Date, 'now').mockRestore()
	})

	it('excludes entries older than the requested window', () => {
		jest.spyOn(Date, 'now').mockReturnValue(new Date('2026-07-30T08:00:00Z').getTime())
		logDiagnosticEvent('warn', 'three hours before cutoff check')

		jest.spyOn(Date, 'now').mockReturnValue(new Date('2026-07-30T12:00:00Z').getTime())
		expect(getDiagnosticLogEntries(2)).toEqual([])
		jest.spyOn(Date, 'now').mockRestore()
	})

	it('caps the buffer, dropping the oldest first', () => {
		for (let i = 0; i < MAX_DIAGNOSTIC_LOG_ENTRIES + 10; i++) {
			logDiagnosticEvent('info', `event ${i}`)
		}
		const entries = getDiagnosticLogEntries(24 * 365)
		expect(entries).toHaveLength(MAX_DIAGNOSTIC_LOG_ENTRIES)
		expect(entries[0]?.message).toBe('event 10')
		expect(entries.at(-1)?.message).toBe(`event ${MAX_DIAGNOSTIC_LOG_ENTRIES + 9}`)
	})
})

describe('formatDiagnosticLog', () => {
	it('formats each entry as a timestamped, leveled line', () => {
		const formatted = formatDiagnosticLog([
			{
				seq: 1,
				timestamp: new Date('2026-07-30T12:00:00Z').getTime(),
				level: 'error',
				message: 'boom',
			},
		])
		expect(formatted).toBe('[2026-07-30T12:00:00.000Z] ERROR: boom')
	})

	it('joins multiple entries with newlines', () => {
		const formatted = formatDiagnosticLog([
			{
				seq: 1,
				timestamp: new Date('2026-07-30T12:00:00Z').getTime(),
				level: 'error',
				message: 'first',
			},
			{
				seq: 2,
				timestamp: new Date('2026-07-30T12:00:01Z').getTime(),
				level: 'warn',
				message: 'second',
			},
		])
		expect(formatted.split('\n')).toHaveLength(2)
	})
})

describe('diagnostic log persistence', () => {
	it('persists logged entries so they survive a reload', async () => {
		logDiagnosticEvent('error', 'persisted entry')
		await flushDiagnosticLogPersistence()

		__resetDiagnosticLogForTests()
		await loadPersistedDiagnosticLog()

		expect(getDiagnosticLogEntries(24)).toEqual([
			expect.objectContaining({ level: 'error', message: 'persisted entry' }),
		])
	})

	it('keeps entries logged before the persisted load resolves, ordered after it', async () => {
		logDiagnosticEvent('error', 'entry from a previous session')
		await flushDiagnosticLogPersistence()
		__resetDiagnosticLogForTests()

		const loadPromise = loadPersistedDiagnosticLog()
		logDiagnosticEvent('info', 'entry logged before load resolved')
		await loadPromise

		const messages = getDiagnosticLogEntries(24).map((entry) => entry.message)
		expect(messages).toEqual(['entry from a previous session', 'entry logged before load resolved'])
	})

	it('starts empty if AsyncStorage has nothing stored yet', async () => {
		await loadPersistedDiagnosticLog()
		expect(getDiagnosticLogEntries(24)).toEqual([])
	})

	it('starts empty if AsyncStorage rejects', async () => {
		mockedStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'))
		await loadPersistedDiagnosticLog()
		expect(getDiagnosticLogEntries(24)).toEqual([])
	})
})

describe('sequence numbering and incremental reads', () => {
	it('stamps each entry with a strictly increasing sequence', () => {
		logDiagnosticEvent('info', 'first')
		logDiagnosticEvent('info', 'second')
		logDiagnosticEvent('info', 'third')

		const seqs = getDiagnosticLogEntries(24).map((entry) => entry.seq)
		expect(seqs).toEqual([1, 2, 3])
	})

	it('gives distinct sequences to entries sharing a millisecond, and reads them incrementally', () => {
		// Freeze the clock: two entries on the same timestamp, which a millisecond cursor can't split.
		jest.spyOn(Date, 'now').mockReturnValue(new Date('2026-07-30T12:00:00Z').getTime())
		logDiagnosticEvent('info', 'same-ms A')
		logDiagnosticEvent('info', 'same-ms B')
		jest.spyOn(Date, 'now').mockRestore()

		// Wide window: the read is about sequence; the frozen timestamps predate 24 h.
		const [a, b] = getDiagnosticLogEntries(24 * 365)
		expect(a?.timestamp).toBe(b?.timestamp)
		expect(a?.seq).not.toBe(b?.seq)

		// "Since A's sequence" returns exactly B — no skip, no duplicate.
		const since = getDiagnosticLogEntriesSince(a?.seq ?? 0)
		expect(since.map((entry) => entry.message)).toEqual(['same-ms B'])
	})

	it('reads exactly the entries after a given sequence, with no gap or overlap', () => {
		for (let i = 1; i <= 5; i++) logDiagnosticEvent('info', `event ${i}`)

		// A reader that last saw seq 2 gets 3,4,5 — and nothing when caught up.
		expect(getDiagnosticLogEntriesSince(2).map((entry) => entry.message)).toEqual([
			'event 3',
			'event 4',
			'event 5',
		])
		expect(getDiagnosticLogEntriesSince(getLatestDiagnosticLogSeq())).toEqual([])
	})

	it('resumes the sequence past the persisted high-water after a process restart', async () => {
		logDiagnosticEvent('info', 'before restart') // seq 1
		logDiagnosticEvent('info', 'also before') // seq 2
		await flushDiagnosticLogPersistence()

		// Simulate a fresh process: reset in-memory state, reload from storage.
		__resetDiagnosticLogForTests()
		await loadPersistedDiagnosticLog()

		logDiagnosticEvent('info', 'after restart')
		const entries = getDiagnosticLogEntries(24)
		const afterRestart = entries.find((entry) => entry.message === 'after restart')
		// Strictly greater than every persisted sequence — never a repeat.
		expect(afterRestart?.seq).toBe(3)
		expect(entries.map((entry) => entry.seq)).toEqual([1, 2, 3])
	})

	it('restamps entries logged before load so they follow the persisted high-water', async () => {
		logDiagnosticEvent('info', 'from a previous session') // persisted as seq 1
		await flushDiagnosticLogPersistence()
		__resetDiagnosticLogForTests()

		// An early-boot entry logged before the persisted load resolves: stamped
		// provisionally as seq 1, it must be restamped to 2 so it stays unique and
		// ordered after the persisted entry rather than colliding with it.
		const loadPromise = loadPersistedDiagnosticLog()
		logDiagnosticEvent('info', 'raced the load')
		await loadPromise

		const entries = getDiagnosticLogEntries(24)
		expect(entries.map((entry) => ({ seq: entry.seq, message: entry.message }))).toEqual([
			{ seq: 1, message: 'from a previous session' },
			{ seq: 2, message: 'raced the load' },
		])
		// And the next entry continues past both — no repeat of the provisional 1.
		logDiagnosticEvent('info', 'after load')
		expect(getLatestDiagnosticLogSeq()).toBe(3)
	})

	it('assigns sequences to a legacy persisted log that predates the seq field', async () => {
		// An older buffer (entries without `seq`) gains unique, increasing
		// sequences on load, and the counter resumes past them.
		await mockedStorage.setItem(
			'faufil-diagnostic-log',
			JSON.stringify([
				{
					timestamp: new Date('2026-07-30T11:00:00Z').getTime(),
					level: 'info',
					message: 'legacy 1',
				},
				{
					timestamp: new Date('2026-07-30T11:00:01Z').getTime(),
					level: 'warn',
					message: 'legacy 2',
				},
			]),
		)
		await loadPersistedDiagnosticLog()

		// Wide window: these legacy timestamps predate a 24 h window from the real
		// clock; the assertion is about migrated sequences, not recency.
		const entries = getDiagnosticLogEntries(24 * 365)
		expect(entries.map((entry) => ({ seq: entry.seq, message: entry.message }))).toEqual([
			{ seq: 1, message: 'legacy 1' },
			{ seq: 2, message: 'legacy 2' },
		])
		logDiagnosticEvent('info', 'new after migration')
		expect(getLatestDiagnosticLogSeq()).toBe(3)
	})
})

describe('createDiagnosticLoggingFetch', () => {
	it('passes through a successful response untouched, without logging anything', async () => {
		const response = new Response('ok', { status: 200 })
		const baseFetch = jest.fn().mockResolvedValue(response)
		const loggingFetch = createDiagnosticLoggingFetch(baseFetch)

		const result = await loggingFetch('https://example.test/trpc')

		expect(result).toBe(response)
		expect(getDiagnosticLogEntries(24)).toEqual([])
	})

	it('logs a warning entry for a non-ok response, without swallowing it', async () => {
		const response = new Response('nope', { status: 503 })
		const baseFetch = jest.fn().mockResolvedValue(response)
		const loggingFetch = createDiagnosticLoggingFetch(baseFetch)

		const result = await loggingFetch('https://example.test/trpc')

		expect(result).toBe(response)
		const entries = getDiagnosticLogEntries(24)
		expect(entries).toHaveLength(1)
		expect(entries[0]?.level).toBe('warn')
		expect(entries[0]?.message).toContain('503')
		expect(entries[0]?.message).toContain('https://example.test/trpc')
	})

	it('logs an error entry when the underlying fetch throws, then rethrows', async () => {
		const baseFetch = jest.fn().mockRejectedValue(new TypeError('Network request failed'))
		const loggingFetch = createDiagnosticLoggingFetch(baseFetch)

		await expect(loggingFetch('https://example.test/trpc')).rejects.toThrow(
			'Network request failed',
		)
		const entries = getDiagnosticLogEntries(24)
		expect(entries).toHaveLength(1)
		expect(entries[0]?.level).toBe('error')
		expect(entries[0]?.message).toContain('Network request failed')
	})
})

describe('installGlobalErrorLogging', () => {
	it('logs an uncaught error and still forwards it to the previous handler', () => {
		const previousHandler = jest.fn()
		let installedHandler: ((error: unknown, isFatal: boolean) => void) | undefined
		const fakeErrorUtils = {
			getGlobalHandler: () => previousHandler,
			setGlobalHandler: (handler: (error: unknown, isFatal: boolean) => void) => {
				installedHandler = handler
			},
		}

		installGlobalErrorLogging(fakeErrorUtils)
		const error = new Error('uncaught boom')
		installedHandler?.(error, true)

		expect(previousHandler).toHaveBeenCalledWith(error, true)
		const entries = getDiagnosticLogEntries(24)
		expect(entries).toHaveLength(1)
		expect(entries[0]?.level).toBe('error')
		expect(entries[0]?.message).toContain('uncaught boom')
		expect(entries[0]?.message).toContain('fatal')
	})

	it('is a no-op when no ErrorUtils global is available', () => {
		expect(() => installGlobalErrorLogging(undefined)).not.toThrow()
	})
})

describe('installConsoleLogging', () => {
	it('logs console.error calls while still calling through to the original', () => {
		const originalError = jest.fn()
		const fakeConsole = { error: originalError, warn: jest.fn() } as unknown as Console

		installConsoleLogging(fakeConsole)
		fakeConsole.error('something broke', 42)

		expect(originalError).toHaveBeenCalledWith('something broke', 42)
		const entries = getDiagnosticLogEntries(24)
		expect(entries).toHaveLength(1)
		expect(entries[0]?.level).toBe('error')
		expect(entries[0]?.message).toContain('something broke')
	})

	it('logs console.warn calls while still calling through to the original', () => {
		const originalWarn = jest.fn()
		const fakeConsole = { error: jest.fn(), warn: originalWarn } as unknown as Console

		installConsoleLogging(fakeConsole)
		fakeConsole.warn('heads up')

		expect(originalWarn).toHaveBeenCalledWith('heads up')
		const entries = getDiagnosticLogEntries(24)
		expect(entries).toHaveLength(1)
		expect(entries[0]?.level).toBe('warn')
	})
})
