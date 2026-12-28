import { describe, expect, it } from 'vitest'

import {
	NOTIFIED_CODES,
	type NotificationFamily,
	alertCauseFamily,
	isCriticalFamily,
	notificationFamilyOf,
	parseNotificationFamily,
} from './notification-family'

describe('notificationFamilyOf', () => {
	it.each<[string, string, NotificationFamily]>([
		['ASSIGNMENT_CHANGED', '2', 'information'],
		['POI_ASSIGNMENT_CREATED', '2', 'destination'],
		['POI_ASSIGNMENT_UNASSIGNED', '2', 'destination'],
		['POI_ASSIGNMENT_ARRIVED', '2', 'destination'],
		['ASSET_STATUS_CHANGED', '2', 'information'],
		['ASSET_TEAM_CHANGED', '2', 'information'],
		['TOUR_UPDATED', '2', 'information'],
		['MESSAGE_SENT', '2', 'message'],
		['MESSAGE_SENT', '3', 'urgent'],
		['ALERT_ACKNOWLEDGED', '2', 'information'],
		['ALERT_CLOSED', '2', 'information'],
		['SOS_LIFTED', '2', 'information'],
	])('%s at level %s is %s', (code, level, family) => {
		expect(notificationFamilyOf({ code, level })).toBe(family)
	})

	it('reads an Alerte from its cause, at its opening as at its escalation', () => {
		for (const code of ['ALERT_RAISED', 'ALERT_ESCALATED']) {
			expect(notificationFamilyOf({ code, level: '4', alertCause: 'sos' })).toBe('sos')
			expect(notificationFamilyOf({ code, level: '4', alertCause: 'check_in_missed' })).toBe(
				'urgent',
			)
			expect(notificationFamilyOf({ code, level: '4', alertCause: 'signal_lost' })).toBe('urgent')
			expect(notificationFamilyOf({ code, level: '4', alertCause: 'no_movement' })).toBe('urgent')
			expect(notificationFamilyOf({ code, level: '3', alertCause: 'battery_low' })).toBe(
				'information',
			)
		}
	})

	// A payload from a server older than the family: the opening's level still tells the cause.
	it('reads an opening without a cause from its level', () => {
		expect(notificationFamilyOf({ code: 'ALERT_RAISED', level: '5' })).toBe('sos')
		expect(notificationFamilyOf({ code: 'ALERT_RAISED', level: '4' })).toBe('urgent')
		expect(notificationFamilyOf({ code: 'ALERT_RAISED', level: '3' })).toBe('information')
		expect(notificationFamilyOf({ code: 'ALERT_ESCALATED', level: '4' })).toBe('urgent')
	})

	it('gives an unknown code the information family', () => {
		expect(notificationFamilyOf({ code: 'SOMETHING_NEW', level: '5' })).toBe('information')
	})

	it('has a family for every notified code', () => {
		for (const code of NOTIFIED_CODES) {
			expect(notificationFamilyOf({ code, level: '2' })).toEqual(expect.any(String))
		}
	})
})

describe('isCriticalFamily', () => {
	it('keeps critical for SOS and Urgent only', () => {
		expect(isCriticalFamily('sos')).toBe(true)
		expect(isCriticalFamily('urgent')).toBe(true)
		for (const family of ['message', 'destination', 'information'] as const) {
			expect(isCriticalFamily(family)).toBe(false)
		}
	})

	it('never makes a low battery critical', () => {
		expect(isCriticalFamily(alertCauseFamily('battery_low'))).toBe(false)
	})
})

describe('parseNotificationFamily', () => {
	it('accepts a known family and refuses anything else', () => {
		expect(parseNotificationFamily('sos')).toBe('sos')
		expect(parseNotificationFamily('loud')).toBeNull()
		expect(parseNotificationFamily(undefined)).toBeNull()
	})
})
