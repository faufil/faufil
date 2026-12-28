import { activeAlertCount, alertSeverity, hasPosition, toDate } from './alert-view'

describe('alertSeverity', () => {
	it('tells a distress from a doubt from an information', () => {
		expect(alertSeverity('sos')).toBe('distress')
		expect(alertSeverity('check_in_missed')).toBe('doubt')
		expect(alertSeverity('signal_lost')).toBe('doubt')
		expect(alertSeverity('battery_low')).toBe('info')
	})
})

describe('activeAlertCount', () => {
	it('counts the open and acknowledged, not the closed', () => {
		expect(
			activeAlertCount([
				{ id: 'a', state: 'open' },
				{ id: 'b', state: 'acknowledged' },
				{ id: 'c', state: 'closed' },
			]),
		).toBe(2)
		expect(activeAlertCount(undefined)).toBe(0)
	})
})

describe('toDate / hasPosition', () => {
	it('revives an ISO string and keeps null', () => {
		expect(toDate('2026-12-20T10:00:00.000Z')?.getTime()).toBe(Date.UTC(2026, 11, 20, 10))
		expect(toDate(null)).toBeNull()
	})
	it('needs both coordinates', () => {
		expect(hasPosition({ lastLat: 1, lastLon: 2 })).toBe(true)
		expect(hasPosition({ lastLat: 1, lastLon: null })).toBe(false)
	})
})
