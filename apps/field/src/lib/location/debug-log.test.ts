const mockGetLog = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		LogLevel: { Verbose: 5 },
		logger: {
			// Real value (@transistorsoft/background-geolocation-types); the vendored .d.ts lies.
			ORDER_DESC: -1,
			getLog: (...args: unknown[]) => mockGetLog(...args),
		},
	},
}))

import { setFieldDebugLoggingEnabled } from '../field-debug'
import { NATIVE_LOG_MAX_ENTRIES } from '../native-log-tail'
import { fieldDebugLoggerConfig, getFieldDebugLog, summarizeLicenseStatus } from './debug-log'
import { NATIVE_LOG_MAX_DAYS } from './native-log-order'

beforeEach(() => {
	jest.clearAllMocks()
	setFieldDebugLoggingEnabled(false)
})

describe('summarizeLicenseStatus', () => {
	it('flags a validation failure when the native log contains the known marker', () => {
		const log = '2026-07-29 18:00:00.000 WARN [BackgroundGeolocation] LICENSE VALIDATION FAILURE'
		expect(summarizeLicenseStatus(log)).toContain('ÉCHEC DE VALIDATION')
	})

	it('reports no failure detected when the marker is absent', () => {
		const log = '2026-07-29 18:00:00.000 INFO [BackgroundGeolocation] ready'
		const result = summarizeLicenseStatus(log)
		expect(result).toContain('aucun échec')
		expect(result).not.toContain('ÉCHEC')
	})
})

describe('getFieldDebugLog', () => {
	it('returns whatever the native SDK log holds, regardless of the debug flag', async () => {
		mockGetLog.mockResolvedValue('2026-07-29 17:35:00.000 INFO onLocation')
		await expect(getFieldDebugLog()).resolves.toBe('2026-07-29 17:35:00.000 INFO onLocation')
	})

	// FIELD-5 — the OOM crash was an unbounded `getLog()`; this locks the bound in place.
	it('never reads unbounded: defaults to the newest-first order and the entry cap', async () => {
		mockGetLog.mockResolvedValue('')
		await getFieldDebugLog()
		expect(mockGetLog).toHaveBeenCalledWith({ order: -1, limit: NATIVE_LOG_MAX_ENTRIES })
		await getFieldDebugLog(50)
		expect(mockGetLog).toHaveBeenCalledWith({ order: -1, limit: 50 })
	})
})

describe('fieldDebugLoggerConfig', () => {
	it('bounds native log retention to a day even when verbose debug logging is disabled', () => {
		expect(fieldDebugLoggerConfig()).toEqual({ logMaxDays: NATIVE_LOG_MAX_DAYS })
	})

	it('requests verbose native logging and the same retention bound when enabled', () => {
		setFieldDebugLoggingEnabled(true)
		expect(fieldDebugLoggerConfig()).toEqual({ logLevel: 5, logMaxDays: NATIVE_LOG_MAX_DAYS })
	})
})
