import { type OutboxEntry, enqueueEntry } from './poi-outbox'
import { resolveSosView } from './sos-state'

const OP = '11111111-1111-4111-8111-111111111111'

function sosEntry(overrides: Partial<OutboxEntry> = {}): OutboxEntry {
	return {
		kind: 'sos-raise',
		id: 'entry-1',
		operationId: OP,
		createdAt: 1,
		status: 'pending',
		attempts: 0,
		...overrides,
	} as OutboxEntry
}

describe('resolveSosView', () => {
	it('is none with no alert and an empty outbox', () => {
		expect(resolveSosView([], [], OP)).toEqual({ kind: 'none' })
		expect(resolveSosView(undefined, [], OP)).toEqual({ kind: 'none' })
	})

	it('says queued (never sent) while the SOS still waits in the outbox', () => {
		expect(resolveSosView([], [sosEntry()], OP)).toEqual({ kind: 'queued' })
		expect(resolveSosView([], [sosEntry({ status: 'sending' })], OP)).toEqual({ kind: 'queued' })
	})

	it('ignores a queued SOS of another Operation', () => {
		expect(resolveSosView([], [sosEntry({ operationId: 'other' })], OP)).toEqual({ kind: 'none' })
	})

	it('says sent once the server holds an open SOS, even if a resend is still queued', () => {
		const alerts = [{ id: 'a1', cause: 'sos', state: 'open' }]
		expect(resolveSosView(alerts, [sosEntry()], OP)).toEqual({ kind: 'sent', alertId: 'a1' })
	})

	it('says acknowledged once a Responsable took it', () => {
		const alerts = [{ id: 'a1', cause: 'sos', state: 'acknowledged' }]
		expect(resolveSosView(alerts, [], OP)).toEqual({ kind: 'acknowledged', alertId: 'a1' })
	})

	it('goes back to none when the SOS is lifted elsewhere (alert no longer active)', () => {
		expect(resolveSosView([], [], OP)).toEqual({ kind: 'none' })
	})

	it('only counts a SOS cause: a battery alert is not a SOS', () => {
		const alerts = [{ id: 'a2', cause: 'battery_low', state: 'open' }]
		expect(resolveSosView(alerts, [], OP)).toEqual({ kind: 'none' })
	})

	it('reports a refused SOS the outbox gave up on', () => {
		expect(resolveSosView([], [sosEntry({ status: 'failed' })], OP)).toEqual({
			kind: 'refused',
			entryId: 'entry-1',
		})
	})
})

describe('sos-raise outbox entry', () => {
	it('is deduplicated: a second press while the first waits is the same SOS', () => {
		const first = enqueueEntry([], sosEntry())
		const second = enqueueEntry(first.entries, sosEntry({ id: 'entry-2' }))
		expect(second.entries).toHaveLength(1)
	})
})
