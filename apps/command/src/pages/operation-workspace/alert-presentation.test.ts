import { INTERNET_ORIGIN } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { type AlertRow, alertSeverity, splitAlerts } from './alert-presentation'

function alert(overrides: Partial<AlertRow>): AlertRow {
	return {
		id: crypto.randomUUID(),
		operationId: crypto.randomUUID(),
		assetId: crypto.randomUUID(),
		userId: null,
		cause: 'sos',
		state: 'open',
		openedAt: '2026-12-20T10:00:00.000Z',
		acknowledgedAt: null,
		acknowledgedBy: null,
		closedAt: null,
		closedBy: null,
		closeReason: null,
		escalatedAt: null,
		lastLat: null,
		lastLon: null,
		lastCapturedAt: null,
		lastBatteryLevel: null,
		soloOutingId: null,
		origin: INTERNET_ORIGIN,
		...overrides,
	}
}

describe('alertSeverity', () => {
	it('tells distress, doubt and information apart', () => {
		expect(alertSeverity('sos')).toBe('distress')
		expect(alertSeverity('check_in_missed')).toBe('doubt')
		expect(alertSeverity('signal_lost')).toBe('doubt')
		expect(alertSeverity('battery_low')).toBe('info')
	})
})

describe('splitAlerts', () => {
	it('puts open before acknowledged, then distress before doubt before information', () => {
		const battery = alert({ cause: 'battery_low' })
		const missed = alert({ cause: 'check_in_missed' })
		const sosTaken = alert({ cause: 'sos', state: 'acknowledged' })
		const sos = alert({ cause: 'sos' })
		const { active } = splitAlerts([battery, sosTaken, missed, sos])
		expect(active).toEqual([sos, missed, battery, sosTaken])
	})

	it('keeps closed Alertes apart, the most recently closed first', () => {
		const older = alert({ state: 'closed', closedAt: '2026-12-20T10:05:00.000Z' })
		const newer = alert({ state: 'closed', closedAt: '2026-12-20T10:30:00.000Z' })
		const open = alert({})
		const { active, past } = splitAlerts([older, open, newer])
		expect(active).toEqual([open])
		expect(past).toEqual([newer, older])
	})
})
