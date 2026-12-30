import type { OutboxEntry } from './poi-outbox'
import { resolveSosView } from './sos-state'

const OP = '11111111-1111-4111-8111-111111111111'

function sos(id: string, status: OutboxEntry['status'], attempts: number): OutboxEntry {
	return { kind: 'sos-raise', id, operationId: OP, createdAt: 1, status, attempts } as OutboxEntry
}

describe('resolveSosView, the try in flight', () => {
	it('counts the tries of the SOS still waiting, for « essai 3 »', () => {
		expect(resolveSosView([], [sos('a', 'sending', 3)], OP)).toEqual({
			kind: 'queued',
			attempts: 3,
		})
	})

	it('leaves out a refused entry', () => {
		const entries = [sos('old', 'failed', 9), sos('new', 'pending', 1)]
		expect(resolveSosView([], entries, OP)).toEqual({ kind: 'queued', attempts: 1 })
	})
})
