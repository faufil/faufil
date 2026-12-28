import { describe, expect, it } from 'vitest'

import { collapseKeyFor } from './collapse-keys'
import { buildNotificationPayload, createNotificationDispatcher } from './dispatcher'
import type { DispatchLogEntry } from './resolve-recipients'
import type { NotificationPayload, NotificationTransport } from './transport'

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

// The id the phone shows the event under, whichever way it arrives.
describe('collapse keys', () => {
	it('keys a Message on its id, the one the app polls it under, and opens Messages', () => {
		const entry = logEntry({ code: 'MESSAGE_SENT', targetType: 'message', targetId: 'msg-1' })
		expect(collapseKeyFor(entry)).toBe('message-msg-1')
		expect(buildNotificationPayload(entry)).toMatchObject({
			collapseKey: 'message-msg-1',
			target: 'Messages',
		})
		expect(buildNotificationPayload(logEntry()).collapseKey).toBeUndefined()
	})

	it('puts the keys keysOf looks up into the payload', async () => {
		const calls: NotificationPayload[] = []
		const transport: NotificationTransport = {
			channel: 'fcm',
			async deliver(_address, payload) {
				calls.push(payload)
				return 'delivered'
			},
		}
		const dispatcher = createNotificationDispatcher({
			transports: [transport],
			resolveRecipients: async () => ['u1'],
			listDevices: async () => [{ channel: 'fcm', address: 'a' }],
			pruneAddress: async () => undefined,
			keysOf: async () => ({
				collapseKey: 'alert-a1-acknowledged',
				displayKey: 'alert-a1',
				alertId: 'a1',
				alertCause: 'sos',
				dispatchId: undefined,
			}),
		})
		await dispatcher.dispatch(logEntry({ code: 'ALERT_ACKNOWLEDGED', level: '3' }))
		expect(calls[0]).toMatchObject({
			collapseKey: 'alert-a1-acknowledged',
			displayKey: 'alert-a1',
			alertId: 'a1',
			alertCause: 'sos',
		})
		expect(calls[0]).not.toHaveProperty('dispatchId')
	})

	// The passage to the next point says so, for its own sound.
	it('marks a destination given on leaving the previous point', () => {
		const created = logEntry({ code: 'POI_ASSIGNMENT_CREATED', targetType: 'poiAssignment' })
		expect(buildNotificationPayload({ ...created, autoAdvance: true }).autoAdvance).toBe(true)
		expect(buildNotificationPayload(created)).not.toHaveProperty('autoAdvance')
	})
})
