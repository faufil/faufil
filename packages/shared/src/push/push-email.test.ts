import { describe, expect, it, vi } from 'vitest'

import { createNotificationDispatcher } from './dispatcher'
import type { DispatchLogEntry } from './resolve-recipients'
import type { NotificationPayload, NotificationTransport } from './transport'

function logEntry(): DispatchLogEntry {
	return {
		id: 'log-1',
		operationId: 'op-1',
		authorId: 'actor-1',
		code: 'ASSIGNMENT_CHANGED',
		level: '2',
		targetType: 'asset',
		targetId: 'asset-1',
	}
}

function recordingTransport(
	channel: NotificationTransport['channel'],
): NotificationTransport & { calls: Array<{ address: string; payload: NotificationPayload }> } {
	const calls: Array<{ address: string; payload: NotificationPayload }> = []
	return {
		channel,
		calls,
		async deliver(address, payload) {
			calls.push({ address, payload })
			return 'delivered'
		},
	}
}

describe('dispatcher e-mail side channel', () => {
	it('sends the push even when the e-mail never resolves', async () => {
		const transport = recordingTransport('unifiedpush')
		const dispatcher = createNotificationDispatcher({
			transports: [transport],
			resolveRecipients: async () => ['user-a'],
			listDevices: async () => [{ channel: 'unifiedpush', address: 'https://x/up/a' }],
			pruneAddress: async () => 0,
			notifyByEmail: () => new Promise<void>(() => {}),
		})

		await dispatcher.dispatch(logEntry())

		expect(transport.calls.map((c) => c.address)).toEqual(['https://x/up/a'])
	})

	it('reports an e-mail failure through onError without failing the dispatch', async () => {
		const onError = vi.fn()
		const failure = new Error('smtp down')
		const dispatcher = createNotificationDispatcher({
			transports: [],
			resolveRecipients: async () => ['user-a'],
			listDevices: async () => [],
			pruneAddress: async () => 0,
			notifyByEmail: async () => {
				throw failure
			},
			onError,
		})

		await dispatcher.dispatch(logEntry())
		await Promise.resolve()

		expect(onError).toHaveBeenCalledWith(failure)
	})
})
