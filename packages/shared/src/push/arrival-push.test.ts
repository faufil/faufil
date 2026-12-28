import { describe, expect, it } from 'vitest'

import { buildApnsBody, buildApnsHeaders } from './apns-transport'
import { buildNotificationPayload } from './dispatcher'
import type { DispatchLogEntry } from './resolve-recipients'

// The arrival push: its own text on both platforms, and a key the phone dedupes
// it on against its own arrival notification.
function entry(overrides: Partial<DispatchLogEntry> = {}): DispatchLogEntry {
	return {
		id: 'log-1',
		operationId: 'op-1',
		authorId: 'user-1',
		code: 'POI_ASSIGNMENT_ARRIVED',
		level: '2',
		targetType: 'poiAssignment',
		targetId: 'pa-1',
		...overrides,
	}
}

describe('arrival push', () => {
	it('carries the POI Assignment as its collapse key, and nothing nominative', () => {
		const payload = buildNotificationPayload(entry())
		expect(payload.collapseKey).toBe('poi-arrival:pa-1')
		expect(JSON.stringify(payload)).not.toMatch(/Poste|name/i)
	})

	it('leaves other codes without a collapse key', () => {
		const payload = buildNotificationPayload(entry({ code: 'POI_ASSIGNMENT_CREATED' }))
		expect(payload).not.toHaveProperty('collapseKey')
	})

	it('renders the arrival text on iPhone, not the dispatch one', () => {
		const body = buildApnsBody(buildNotificationPayload(entry()))
		expect(body.aps).toMatchObject({
			alert: { 'title-loc-key': 'push.arrival.title', 'loc-key': 'push.arrival.body' },
		})
	})

	it('sends the collapse key as apns-collapse-id, only when there is one', () => {
		const arrival = buildApnsHeaders(buildNotificationPayload(entry()), 'app.bundle', 'jwt')
		expect(arrival['apns-collapse-id']).toBe('poi-arrival:pa-1')
		const other = buildApnsHeaders(
			buildNotificationPayload(entry({ code: 'ASSET_STATUS_CHANGED' })),
			'app.bundle',
			'jwt',
		)
		expect(other).not.toHaveProperty('apns-collapse-id')
	})
})
