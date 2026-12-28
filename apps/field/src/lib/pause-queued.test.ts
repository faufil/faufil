import { isPauseQueued } from './pause-queued'
import type { OutboxEntry } from './poi-outbox'

const STATUSES = [
	{ id: 'st-available', code: 'available' as const },
	{ id: 'st-unavailable', code: 'unavailable' as const },
]

describe('isPauseQueued', () => {
	function statusEntry(
		statusId: string,
		status: OutboxEntry['status'],
		createdAt = 0,
	): OutboxEntry {
		return {
			id: `e-${statusId}-${status}`,
			kind: 'asset-set-status',
			operationId: 'op-1',
			statusId,
			createdAt,
			status,
			attempts: 0,
		}
	}

	it('is true while the unavailable status write waits in the queue', () => {
		expect(isPauseQueued([statusEntry('st-unavailable', 'pending')], STATUSES, 'op-1')).toBe(true)
		expect(isPauseQueued([statusEntry('st-unavailable', 'sending')], STATUSES, 'op-1')).toBe(true)
	})

	it('is false once the write was refused, or when another status waits', () => {
		expect(isPauseQueued([statusEntry('st-unavailable', 'failed')], STATUSES, 'op-1')).toBe(false)
		expect(isPauseQueued([statusEntry('st-available', 'pending')], STATUSES, 'op-1')).toBe(false)
	})

	it('is false once a status picked after the pause waits instead', () => {
		const entries = [
			statusEntry('st-unavailable', 'pending', 1),
			statusEntry('st-available', 'pending', 2),
		]
		expect(isPauseQueued(entries, STATUSES, 'op-1')).toBe(false)
	})

	it('ignores a pause queued for another Operation', () => {
		expect(isPauseQueued([statusEntry('st-unavailable', 'pending')], STATUSES, 'op-2')).toBe(false)
	})

	it('is false without a status list', () => {
		expect(isPauseQueued([statusEntry('st-unavailable', 'pending')], undefined, 'op-1')).toBe(false)
	})
})
