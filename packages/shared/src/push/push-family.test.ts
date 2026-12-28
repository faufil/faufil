import { describe, expect, it } from 'vitest'

import { buildNotificationPayload } from './dispatcher'
import type { DispatchLogEntry } from './resolve-recipients'

function logEntry(overrides: Partial<DispatchLogEntry> = {}): DispatchLogEntry {
	return {
		id: 'log-1',
		operationId: 'op-1',
		authorId: 'actor-1',
		code: 'ASSIGNMENT_CHANGED',
		level: '2',
		targetType: 'asset',
		targetId: 'asset-1',
		...overrides,
	}
}

// The family travels in the payload, and picks the render mode.
describe('notification family', () => {
	it('a low battery is information, never critical', () => {
		const payload = buildNotificationPayload(
			logEntry({ code: 'ALERT_RAISED', level: '3', alertCause: 'battery_low' }),
		)
		expect(payload).toMatchObject({ family: 'information', renderMode: 'alert' })
	})

	it('an escalated SOS stays an SOS, an escalated missed Check-in is urgent', () => {
		const sos = logEntry({ code: 'ALERT_ESCALATED', level: '4', alertCause: 'sos' })
		expect(buildNotificationPayload(sos)).toMatchObject({ family: 'sos', renderMode: 'critical' })
		const checkIn = logEntry({ code: 'ALERT_ESCALATED', level: '4', alertCause: 'check_in_missed' })
		expect(buildNotificationPayload(checkIn)).toMatchObject({
			family: 'urgent',
			renderMode: 'critical',
		})
	})

	it.each([
		['ASSIGNMENT_CHANGED', 'information'],
		['POI_ASSIGNMENT_CREATED', 'destination'],
		['MESSAGE_SENT', 'message'],
		['ALERT_CLOSED', 'information'],
	] as const)('%s carries the %s family', (code, family) => {
		expect(buildNotificationPayload(logEntry({ code })).family).toBe(family)
	})
})
