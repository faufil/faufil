import { describe, expect, it } from 'vitest'

import { buildNotificationPayload } from './dispatcher'
import type { DispatchLogEntry } from './resolve-recipients'

function logEntry(overrides: Partial<DispatchLogEntry>): DispatchLogEntry {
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

// The phone writes the name and the text, read from Faufil on receipt. What
// goes through Google, Apple or a UnifiedPush distributor keeps only ids and categories, for
// every channel alike (they all carry this one payload).
describe('push payload of a named event', () => {
	it.each([
		logEntry({ code: 'ALERT_RAISED', level: '4', alertCause: 'sos' }),
		logEntry({ code: 'MESSAGE_SENT', level: '3', targetType: 'message', targetId: 'msg-1' }),
		logEntry({ code: 'POI_ASSIGNMENT_ARRIVED', targetType: 'poiAssignment', targetId: 'pa-1' }),
	])('$code carries no name, text or place', (entry) => {
		const payload = buildNotificationPayload(entry, {
			collapseKey: 'key-1',
			displayKey: 'display-1',
			alertId: 'alert-1',
			alertCause: 'sos',
			dispatchId: 'dispatch-1',
		})
		expect(Object.keys(payload).sort()).toEqual([
			'alertCause',
			'alertId',
			'code',
			'collapseKey',
			'dispatchId',
			'displayKey',
			'family',
			'level',
			'logEntryId',
			'operationId',
			'renderMode',
			'target',
		])
	})
})
