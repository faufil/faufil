// Split from debug-log.test.ts (Sentry FIELD-5): this covers the write side
// (fieldDebugLog/fieldDebugLogReading/fieldDebugLogReport), unaffected by the OOM fix,
// which is entirely on the read side (debug-log.test.ts + native-log-order.test.ts).
const mockLoggerInfo = jest.fn()

jest.mock('react-native-background-geolocation', () => ({
	__esModule: true,
	default: {
		logger: {
			info: (...args: unknown[]) => mockLoggerInfo(...args),
		},
	},
}))

import { setFieldDebugLoggingEnabled } from '../field-debug'
import { fieldDebugLog, fieldDebugLogReading, fieldDebugLogReport } from './debug-log'

beforeEach(() => {
	jest.clearAllMocks()
	setFieldDebugLoggingEnabled(false)
})

describe('fieldDebugLog', () => {
	it('does not write to the native logger when debug logging is disabled', () => {
		fieldDebugLog('should not appear')
		expect(mockLoggerInfo).not.toHaveBeenCalled()
	})

	it('writes a tagged message to the native SDK logger when enabled', () => {
		setFieldDebugLoggingEnabled(true)
		fieldDebugLog('position.report reussi')
		expect(mockLoggerInfo).toHaveBeenCalledWith('[Faufil] position.report reussi')
	})
})

describe('fieldDebugLogReading', () => {
	it('logs a reading with its source when enabled', () => {
		setFieldDebugLoggingEnabled(true)
		fieldDebugLogReading('heartbeat', {
			lat: 45.75,
			lon: 4.85,
			accuracy: 12,
			heading: null,
			speed: null,
			batteryLevel: null,
			capturedAt: new Date('2026-07-29T17:35:00Z'),
		})

		expect(mockLoggerInfo).toHaveBeenCalledTimes(1)
		const [message] = mockLoggerInfo.mock.calls[0] as [string]
		expect(message).toContain('source=heartbeat')
		expect(message).toContain('lat=45.75')
		expect(message).toContain('lon=4.85')
		expect(message).toContain('2026-07-29T17:35:00.000Z')
	})

	it('stays silent when disabled', () => {
		fieldDebugLogReading('location', {
			lat: 45.75,
			lon: 4.85,
			accuracy: 12,
			heading: null,
			speed: null,
			batteryLevel: null,
			capturedAt: new Date('2026-07-29T17:35:00Z'),
		})
		expect(mockLoggerInfo).not.toHaveBeenCalled()
	})
})

describe('fieldDebugLogReport', () => {
	const reading = {
		lat: 45.75,
		lon: 4.85,
		accuracy: 12,
		heading: null,
		speed: null,
		batteryLevel: null,
		capturedAt: new Date('2026-07-29T17:35:00Z'),
	}

	it('includes both the emission timestamp and the elapsed time since it, not just capturedAt', () => {
		setFieldDebugLoggingEnabled(true)
		const emittedAt = new Date('2026-07-29T18:00:00.000Z')
		jest.spyOn(Date, 'now').mockReturnValue(new Date('2026-07-29T18:00:00.450Z').getTime())

		fieldDebugLogReport('réussi', reading, emittedAt)

		const [message] = mockLoggerInfo.mock.calls[0] as [string]
		expect(message).toContain('capturedAt=2026-07-29T17:35:00.000Z')
		expect(message).toContain('émisÀ=2026-07-29T18:00:00.000Z')
		expect(message).toContain('écouléMs=450')
		jest.spyOn(Date, 'now').mockRestore()
	})

	it('appends the optional extra detail (e.g. an error) when provided', () => {
		setFieldDebugLoggingEnabled(true)
		fieldDebugLogReport('échoué', reading, new Date(), 'error=Error: network down')
		const [message] = mockLoggerInfo.mock.calls[0] as [string]
		expect(message).toContain('error=Error: network down')
	})

	it('stays silent when disabled', () => {
		fieldDebugLogReport('tentative', reading, new Date())
		expect(mockLoggerInfo).not.toHaveBeenCalled()
	})
})
