import { describe, expect, it } from 'vitest'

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

// A recording transport for a given channel.
function recordingTransport(
	channel: NotificationTransport['channel'],
	result: 'delivered' | 'dead' | 'error' = 'delivered',
): NotificationTransport & { calls: Array<{ address: string; payload: NotificationPayload }> } {
	const calls: Array<{ address: string; payload: NotificationPayload }> = []
	return {
		channel,
		calls,
		async deliver(address, payload) {
			calls.push({ address, payload })
			return result
		},
	}
}

describe('buildNotificationPayload', () => {
	it('is signal-minimal and categorical — no nominative fields (GDPR)', () => {
		const payload = buildNotificationPayload(logEntry())
		// Exactly the routing/render fields; nothing that names an Asset/POI/User or a position.
		expect(Object.keys(payload).sort()).toEqual([
			'code',
			'family',
			'level',
			'logEntryId',
			'operationId',
			'renderMode',
			'target',
		])
		expect(payload).toMatchObject({
			code: 'ASSIGNMENT_CHANGED',
			operationId: 'op-1',
			logEntryId: 'log-1',
			level: '2',
			target: 'Me',
			renderMode: 'alert',
		})
	})

	it('carries the logEntryId as the client dedup key', () => {
		expect(buildNotificationPayload(logEntry({ id: 'entry-xyz' })).logEntryId).toBe('entry-xyz')
	})
})

// Which notifications pierce silent mode and sleep.
describe('render mode (critical)', () => {
	it.each(['ALERT_RAISED', 'ALERT_ESCALATED'] as const)('%s is critical', (code) => {
		expect(buildNotificationPayload(logEntry({ code, level: '4' })).renderMode).toBe('critical')
	})

	it('an urgent Message (bumped to level 3) is critical, an ordinary one stays an alert', () => {
		expect(
			buildNotificationPayload(logEntry({ code: 'MESSAGE_SENT', level: '3' })).renderMode,
		).toBe('critical')
		expect(
			buildNotificationPayload(logEntry({ code: 'MESSAGE_SENT', level: '2' })).renderMode,
		).toBe('alert')
	})

	it("an Alerte opens the Alertes tab, never the crew's own", () => {
		for (const code of [
			'ALERT_RAISED',
			'ALERT_ESCALATED',
			'ALERT_ACKNOWLEDGED',
			'ALERT_CLOSED',
		] as const) {
			expect(buildNotificationPayload(logEntry({ code, level: '3' })).target).toBe('Alerts')
		}
	})

	it('acknowledging or closing an Alerte is not piercing', () => {
		for (const code of ['ALERT_ACKNOWLEDGED', 'ALERT_CLOSED'] as const) {
			expect(buildNotificationPayload(logEntry({ code, level: '3' })).renderMode).toBe('alert')
		}
	})

	it('only a device that declared the grant receives the critical mode', async () => {
		const transport = recordingTransport('unifiedpush')
		const dispatcher = createNotificationDispatcher({
			transports: [transport],
			resolveRecipients: async () => ['u1'],
			listDevices: async () => [
				{ channel: 'unifiedpush', address: 'granted', criticalGranted: true },
				{ channel: 'unifiedpush', address: 'refused', criticalGranted: false },
				{ channel: 'unifiedpush', address: 'unknown' },
			],
			pruneAddress: async () => undefined,
		})
		await dispatcher.dispatch(logEntry({ code: 'ALERT_RAISED', level: '4' }))
		expect(transport.calls.map((c) => [c.address, c.payload.renderMode])).toEqual([
			['granted', 'critical'],
			['refused', 'alert'],
			['unknown', 'alert'],
		])
	})
})

describe('createNotificationDispatcher', () => {
	it('delivers the payload to every recipient device via the matching channel transport', async () => {
		const transport = recordingTransport('unifiedpush')
		const dispatcher = createNotificationDispatcher({
			transports: [transport],
			resolveRecipients: async () => ['user-a', 'user-b'],
			listDevices: async () => [
				{ channel: 'unifiedpush', address: 'https://x/up/a' },
				{ channel: 'unifiedpush', address: 'https://x/up/b' },
			],
			pruneAddress: async () => 0,
		})

		await dispatcher.dispatch(logEntry())

		expect(transport.calls.map((c) => c.address)).toEqual(['https://x/up/a', 'https://x/up/b'])
		expect(transport.calls[0].payload.code).toBe('ASSIGNMENT_CHANGED')
	})

	it('dispatches nothing when the code has no recipients (not on the allowlist)', async () => {
		const transport = recordingTransport('unifiedpush')
		const dispatcher = createNotificationDispatcher({
			transports: [transport],
			resolveRecipients: async () => [],
			listDevices: async () => {
				throw new Error('should not be called when there are no recipients')
			},
			pruneAddress: async () => 0,
		})
		await dispatcher.dispatch(logEntry())
		expect(transport.calls).toHaveLength(0)
	})

	it('prunes an address the transport reports dead', async () => {
		const transport = recordingTransport('unifiedpush', 'dead')
		const pruned: string[] = []
		const dispatcher = createNotificationDispatcher({
			transports: [transport],
			resolveRecipients: async () => ['user-a'],
			listDevices: async () => [{ channel: 'unifiedpush', address: 'https://x/up/dead' }],
			pruneAddress: async (address) => {
				pruned.push(address)
				return 1
			},
		})
		await dispatcher.dispatch(logEntry())
		expect(pruned).toEqual(['https://x/up/dead'])
	})

	it('skips a device whose channel has no transport on this deployment (e.g. iOS/APNs self-hosted)', async () => {
		const ntfy = recordingTransport('unifiedpush')
		const dispatcher = createNotificationDispatcher({
			transports: [ntfy], // no apns transport registered
			resolveRecipients: async () => ['user-a'],
			listDevices: async () => [
				{ channel: 'apns', address: 'apns-token-1' },
				{ channel: 'unifiedpush', address: 'https://x/up/a' },
			],
			pruneAddress: async () => 0,
		})
		await dispatcher.dispatch(logEntry())
		// Only the UnifiedPush device was reached; the APNs one was skipped, not pruned.
		expect(ntfy.calls.map((c) => c.address)).toEqual(['https://x/up/a'])
	})
})
