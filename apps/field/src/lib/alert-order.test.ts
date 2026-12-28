import type { AlertCause, AlertState } from '@faufil/domain'

import { distanceFromMe, sortAlerts, sortClosedAlerts } from './alert-order'

describe('sortAlerts', () => {
	const at = (minutes: number) => new Date(Date.UTC(2026, 11, 27, 18, minutes)).toISOString()
	const alert = (id: string, cause: AlertCause, state: AlertState, openedMinute: number) => ({
		id,
		cause,
		state,
		openedAt: at(openedMinute),
	})

	it('puts the SOS first, then the doubt, then the information; open before taken; newest first', () => {
		const sorted = sortAlerts([
			alert('battery', 'battery_low', 'open', 50),
			alert('doubt-taken-new', 'check_in_missed', 'acknowledged', 40),
			alert('doubt-open-old', 'signal_lost', 'open', 1),
			alert('sos-taken', 'sos', 'acknowledged', 30),
			alert('sos-open-old', 'sos', 'open', 2),
			alert('sos-open-new', 'sos', 'open', 20),
			alert('doubt-open-new', 'no_movement', 'open', 10),
		])
		expect(sorted.map((a) => a.id)).toEqual([
			'sos-open-new',
			'sos-open-old',
			'sos-taken',
			'doubt-open-new',
			'doubt-open-old',
			'doubt-taken-new',
			'battery',
		])
	})

	it('does not reorder the array it was given', () => {
		const input = [alert('b', 'battery_low', 'open', 1), alert('s', 'sos', 'open', 1)]
		sortAlerts(input)
		expect(input.map((a) => a.id)).toEqual(['b', 's'])
	})
})

describe('distanceFromMe', () => {
	const paris = { lat: 48.8566, lon: 2.3522 }

	it('is the straight-line distance between my last reading and the Alerte', () => {
		const meters = distanceFromMe(paris, { lastLat: 48.8566, lastLon: 2.3685 })
		expect(meters).toBeGreaterThan(1150)
		expect(meters).toBeLessThan(1250)
	})

	it('is unknown when either position is missing', () => {
		expect(distanceFromMe(null, { lastLat: 48.8, lastLon: 2.3 })).toBeNull()
		expect(distanceFromMe(paris, { lastLat: null, lastLon: 2.3 })).toBeNull()
		expect(distanceFromMe(paris, { lastLat: 48.8, lastLon: null })).toBeNull()
	})
})

describe('sortClosedAlerts', () => {
	it('lists the most recently closed first, whatever the cause', () => {
		const closed = (id: string, cause: AlertCause, closedMinute: number | null) => ({
			id,
			cause,
			closedAt: closedMinute === null ? null : new Date(Date.UTC(2026, 11, 27, 18, closedMinute)),
		})
		const sorted = sortClosedAlerts([
			closed('sos-old', 'sos', 1),
			closed('unknown', 'battery_low', null),
			closed('signal-new', 'signal_lost', 50),
		])
		expect(sorted.map((a) => a.id)).toEqual(['signal-new', 'sos-old', 'unknown'])
	})
})
