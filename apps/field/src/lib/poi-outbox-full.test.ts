import {
	MAX_OUTBOX_ENTRIES,
	type OutboxEntry,
	type OutboxEntryStatus,
	type PoiCreateEntry,
	enqueueEntry,
} from './poi-outbox'

// A full outbox refused the next write, an SOS included, and counted the failed
// entries still waiting to be dismissed.

function poiEntry(index: number, status: OutboxEntryStatus = 'pending'): PoiCreateEntry {
	return {
		id: `poi-${index}`,
		kind: 'poi-create',
		operationId: 'op-1',
		payload: {
			name: `Point ${index}`,
			poiTypeId: 'type-1',
			lat: 48.85,
			lon: 2.35,
			dangerous: false,
		},
		icon: 'Flag',
		color: '#1d4ed8',
		createdAt: index,
		status,
		attempts: 0,
	}
}

function fullOutbox(status: OutboxEntryStatus = 'pending'): OutboxEntry[] {
	return Array.from({ length: MAX_OUTBOX_ENTRIES }, (_, index) => poiEntry(index, status))
}

const base = { operationId: 'op-1', createdAt: 5000, status: 'pending', attempts: 0 } as const

const lifeSaving: OutboxEntry[] = [
	{ ...base, id: 'sos', kind: 'sos-raise' },
	{ ...base, id: 'check-in', kind: 'solo-check-in', soloOutingId: 'outing-1', capturedAt: 4000 },
	{ ...base, id: 'end', kind: 'solo-end', soloOutingId: 'outing-1' },
]

describe('enqueueEntry on a full outbox', () => {
	it.each(lifeSaving.map((entry) => [entry.kind, entry] as const))(
		'always accepts a %s',
		(_kind, entry) => {
			const result = enqueueEntry(fullOutbox(), entry)

			expect(result.accepted).toBe(true)
			expect(result.entries).toHaveLength(MAX_OUTBOX_ENTRIES + 1)
			expect(result.entries.at(-1)).toBe(entry)
		},
	)

	it('still refuses any other write past the limit', () => {
		const result = enqueueEntry(fullOutbox(), poiEntry(999))

		expect(result).toMatchObject({ accepted: false, reason: 'full' })
		expect(result.entries).toHaveLength(MAX_OUTBOX_ENTRIES)
	})

	it('does not count failed entries toward the limit, and keeps them', () => {
		const result = enqueueEntry(fullOutbox('failed'), poiEntry(999))

		expect(result.accepted).toBe(true)
		expect(result.entries).toHaveLength(MAX_OUTBOX_ENTRIES + 1)
		expect(result.entries.filter((entry) => entry.status === 'failed')).toHaveLength(
			MAX_OUTBOX_ENTRIES,
		)
	})

	it('still deduplicates a second SOS on a full outbox', () => {
		const once = enqueueEntry(fullOutbox(), { ...base, id: 'sos-1', kind: 'sos-raise' })
		const twice = enqueueEntry(once.entries, { ...base, id: 'sos-2', kind: 'sos-raise' })

		expect(twice.entries).toHaveLength(MAX_OUTBOX_ENTRIES + 1)
		expect(twice.entries.map((entry) => entry.id)).not.toContain('sos-2')
	})
})
