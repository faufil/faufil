import { sendOutboxEntry } from './outbox-send'
import type { OutboxEntry } from './poi-outbox'
import { type SoloExtendEntry, pendingExtensionEnd, refusedExtensionIds } from './solo-extend'

const end = Date.parse('2026-12-27T14:00:00Z')

function extension(overrides: Partial<SoloExtendEntry>): SoloExtendEntry {
	return {
		kind: 'solo-extend',
		id: 'e1',
		operationId: 'op',
		soloOutingId: 'outing',
		fromPlannedEndAt: end,
		durationMinutes: 60,
		createdAt: 1,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

describe('the waiting extensions of a Sortie', () => {
	it('leads to the end the last one gives', () => {
		const entries: OutboxEntry[] = [
			extension({ id: 'e2', createdAt: 2, fromPlannedEndAt: end + 3_600_000, durationMinutes: 30 }),
			extension({ id: 'e1', createdAt: 1 }),
		]
		expect(pendingExtensionEnd(entries, 'outing')).toEqual(new Date(end + 90 * 60_000))
	})

	it('ignores a refused one and another Sortie, and lists the refused', () => {
		const entries: OutboxEntry[] = [
			extension({ id: 'refused', status: 'failed' }),
			extension({ id: 'other', soloOutingId: 'other' }),
		]
		expect(pendingExtensionEnd(entries, 'outing')).toBeNull()
		expect(refusedExtensionIds(entries, 'outing')).toEqual(['refused'])
	})
})

describe('sending an extension', () => {
	it('reaches soloOuting.extend with the end it starts from', async () => {
		const mutate = jest.fn(async () => undefined)
		const client = { soloOuting: { extend: { mutate } } }
		await sendOutboxEntry(client as never, extension({ durationMinutes: 30 }))
		expect(mutate).toHaveBeenCalledWith({
			id: 'outing',
			fromPlannedEndAt: new Date(end),
			durationMinutes: 30,
		})
	})
})
