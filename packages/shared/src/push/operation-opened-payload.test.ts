import { describe, expect, it } from 'vitest'

import { buildApnsBody, buildApnsHeaders } from './apns-transport'
import { locKeyStemFor } from './apns-loc-keys'
import { buildNotificationPayload } from './dispatcher'
import type { DispatchLogEntry } from './resolve-recipients'

function statusEntry(newStatusCode: string): DispatchLogEntry {
	return {
		id: 'log-1',
		operationId: 'op-1',
		authorId: 'admin',
		code: 'OPERATION_STATUS_CHANGED',
		level: '2',
		targetType: null,
		targetId: null,
		newStatusCode,
	}
}

describe('the « Opération ouverte » payload', () => {
	it('carries its own code, under the entry it stands for, and no name', () => {
		const payload = buildNotificationPayload(statusEntry('ACTIVE'))
		expect(payload).toEqual({
			code: 'OPERATION_OPENED',
			operationId: 'op-1',
			logEntryId: 'log-1',
			level: '2',
			target: 'Me',
			renderMode: 'alert',
			family: 'destination',
			displayKey: 'operation-opened:op-1',
		})
	})

	it('rings with the Destination sound and offers « Ouvrir » on an iPhone', () => {
		const payload = buildNotificationPayload(statusEntry('ACTIVE'))
		const body = buildApnsBody(payload) as { aps: Record<string, unknown> }
		expect(body.aps).toMatchObject({
			alert: {
				'title-loc-key': 'push.operationOpened.title',
				'loc-key': 'push.operationOpened.body',
			},
			sound: 'faufil_destination.wav',
			category: 'operation-opened',
		})
		expect(buildApnsHeaders(payload, 'topic', 'token')['apns-collapse-id']).toBe(
			'operation-opened:op-1',
		)
	})

	// A build without `push.operationOpened` would show the raw key: it gets the generic text.
	it.each([
		['1.66.0 (2001)', 'generic'],
		[null, 'generic'],
		['1.67.0 (2050)', 'operationOpened'],
	])('reads on an iPhone at %s as %s', (appVersion, stem) => {
		const payload = buildNotificationPayload(statusEntry('ACTIVE'))
		expect(locKeyStemFor(payload, appVersion)).toBe(stem)
	})

	it('keeps the Journal code for any other status change', () => {
		expect(buildNotificationPayload(statusEntry('CLOSED')).code).toBe('OPERATION_STATUS_CHANGED')
	})
})
