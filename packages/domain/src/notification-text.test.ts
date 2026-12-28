import { describe, expect, it } from 'vitest'

import {
	alertDisplayKey,
	alertFollowUpNotificationKey,
	alertKeysSettledBy,
	alertNotificationKey,
	tripNotificationKey,
} from './notification-keys'
import { notificationTextStem } from './notification-text'

describe('notificationTextStem', () => {
	it('says « Destination retirée » for a withdrawn destination', () => {
		expect(notificationTextStem({ code: 'POI_ASSIGNMENT_UNASSIGNED', level: '2' })).toBe(
			'unassigned',
		)
	})

	it('tells a taking in charge and an end of an SOS from those of another Alerte', () => {
		const stem = (code: string, alertCause: 'sos' | 'check_in_missed' | undefined) =>
			notificationTextStem({ code, level: '3', alertCause })
		expect(stem('ALERT_ACKNOWLEDGED', 'sos')).toBe('sosAcknowledged')
		expect(stem('ALERT_CLOSED', 'sos')).toBe('sosClosed')
		expect(stem('ALERT_ACKNOWLEDGED', 'check_in_missed')).toBe('alertAcknowledged')
		expect(stem('ALERT_CLOSED', undefined)).toBe('alertClosed')
	})

	it('says « En route » for a destination the server gave on leaving a point', () => {
		const created = { code: 'POI_ASSIGNMENT_CREATED', level: '2' }
		expect(notificationTextStem({ ...created, autoAdvance: true })).toBe('nextPoint')
		expect(notificationTextStem(created)).toBe('dispatch')
	})

	it('keeps the earlier stems', () => {
		expect(notificationTextStem({ code: 'MESSAGE_SENT', level: '3' })).toBe('urgentMessage')
		expect(notificationTextStem({ code: 'POI_ASSIGNMENT_ARRIVED', level: '2' })).toBe('arrival')
		expect(notificationTextStem({ code: 'SOMETHING_NEW', level: '2' })).toBe('generic')
	})
})

describe('notification keys', () => {
	it('shows every event of one Alerte under the opening', () => {
		expect(alertDisplayKey('a1')).toBe(alertNotificationKey('a1', false))
	})

	it('gives each follow-up a key of its own, apart from the opening and the escalation', () => {
		const keys = [
			alertNotificationKey('a1', false),
			alertNotificationKey('a1', true),
			alertFollowUpNotificationKey('a1', 'acknowledged'),
			alertFollowUpNotificationKey('a1', 'closed'),
		]
		expect(new Set(keys).size).toBe(4)
	})

	it('settles the opening and the escalation', () => {
		expect(alertKeysSettledBy('a1')).toEqual([
			alertNotificationKey('a1', false),
			alertNotificationKey('a1', true),
		])
	})

	it('keys the trip notification on the Moyen', () => {
		expect(tripNotificationKey('m1')).toBe(tripNotificationKey('m1'))
		expect(tripNotificationKey('m1')).not.toBe(tripNotificationKey('m2'))
	})
})
