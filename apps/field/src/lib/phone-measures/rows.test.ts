import { phoneMeasureRowSchema } from '@faufil/domain'

import { toIngestRow } from './rows'

const OPERATION = '0b6f3f43-3c7a-4d5e-9c43-1df1a8f3c1aa'

// A row as NavisPhoneMeasuresModule.kt writes it.
const nativeRow = {
	operationId: OPERATION,
	launchId: 'a1b2c3',
	seq: 41,
	capturedAt: Date.UTC(2026, 11, 27, 9, 30),
	uptimeMs: 7_200_000,
	awakeUptimeMs: 3_600_000,
	osVersion: 'Android 14',
	appVersion: '1.8.0',
	soloOutingActive: false,
	transport: 'cellular',
	networkType: 13,
	signal: 3,
	batteryLevel: 64,
	isCharging: false,
	powerSaver: true,
	screenOn: false,
	appState: 'background',
}

describe('toIngestRow', () => {
	it('gives a row the server accepts, with the network translated', () => {
		const row = toIngestRow(JSON.stringify(nativeRow))
		expect(row).toMatchObject({ seq: 41, network: '4g', capturedAt: '2026-12-27T09:30:00.000Z' })
		expect(row).not.toHaveProperty('transport')
		expect(row).not.toHaveProperty('networkType')
		const parsed = phoneMeasureRowSchema.safeParse(row)
		expect(parsed.success).toBe(true)
	})

	it('carries the reason of the last exit', () => {
		const row = toIngestRow(JSON.stringify({ ...nativeRow, exitReason: 'low-memory' }))
		expect(phoneMeasureRowSchema.parse(row).exitReason).toBe('low-memory')
	})

	it('refuses a row it cannot read', () => {
		expect(toIngestRow('{"seq":4')).toBeNull()
		expect(toIngestRow('null')).toBeNull()
		expect(toIngestRow(JSON.stringify({ ...nativeRow, seq: undefined }))).toBeNull()
		expect(toIngestRow(JSON.stringify({ ...nativeRow, capturedAt: 'hier' }))).toBeNull()
	})
})
