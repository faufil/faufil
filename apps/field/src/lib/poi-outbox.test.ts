import {
	type AssetSetStatusEntry,
	MAX_OUTBOX_ENTRIES,
	type MessageSendEntry,
	type OutboxEntry,
	type PoiCreateEntry,
	type PoiMarkArrivedEntry,
	cancelEntry,
	dismissFailed,
	enqueueEntry,
	markFailed,
	markRetryable,
	markSending,
	markSent,
	migratePersistedOutboxEntries,
	nextToSend,
	outboxMarkers,
	recoverInterruptedSends,
} from './poi-outbox'

function entry(overrides: Partial<PoiCreateEntry> = {}): PoiCreateEntry {
	return {
		id: overrides.id ?? '11111111-1111-4111-8111-111111111111',
		kind: 'poi-create',
		operationId: 'op-1',
		payload: {
			name: 'Point de rassemblement',
			poiTypeId: 'type-1',
			lat: 48.85,
			lon: 2.35,
			dangerous: false,
		},
		icon: 'Flag',
		color: '#1d4ed8',
		createdAt: 1000,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

function statusEntry(overrides: Partial<AssetSetStatusEntry> = {}): AssetSetStatusEntry {
	return {
		id: overrides.id ?? 'status-entry-1',
		kind: 'asset-set-status',
		operationId: 'op-1',
		statusId: 'status-unavailable',
		createdAt: 1000,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

function arrivedEntry(overrides: Partial<PoiMarkArrivedEntry> = {}): PoiMarkArrivedEntry {
	return {
		id: overrides.id ?? 'arrived-entry-1',
		kind: 'poi-mark-arrived',
		operationId: 'op-1',
		poiAssignmentId: 'assignment-1',
		createdAt: 1000,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

function messageEntry(overrides: Partial<MessageSendEntry> = {}): MessageSendEntry {
	return {
		id: overrides.id ?? 'message-entry-1',
		kind: 'message-send',
		operationId: 'op-1',
		targetType: 'asset',
		targetAssetId: 'asset-1',
		text: 'Point tenu',
		createdAt: 1000,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

// A write made in a dead zone was simply lost. These pin the parts that have
// to be provable without a device: order, bounding, deduplication, and when an entry
// gives up — across every kind the outbox now covers.
describe('enqueueEntry', () => {
	it('accepts a write and keeps it', () => {
		const result = enqueueEntry([], entry())

		expect(result.accepted).toBe(true)
		expect(result.entries).toHaveLength(1)
	})

	// The position queue drops its oldest on overflow, because a recent fix beats a stale
	// one. Every one of these writes is the opposite: a deliberate act by a person, and the
	// oldest is no less valuable. Silently dropping one would be exactly the mute loss the
	// ticket forbids.
	it('refuses the new write when full, rather than silently dropping an old one', () => {
		const full = Array.from({ length: MAX_OUTBOX_ENTRIES }, (_, index) =>
			entry({ id: `id-${index}`, createdAt: index }),
		)

		const result = enqueueEntry(full, entry({ id: 'overflowing' }))

		expect(result.accepted).toBe(false)
		expect(result).toMatchObject({ reason: 'full' })
		expect(result.entries).toHaveLength(MAX_OUTBOX_ENTRIES)
		// Every original write is still there — nothing was lost to make room.
		expect(result.entries.map((e) => e.id)).not.toContain('overflowing')
		expect(result.entries[0]?.id).toBe('id-0')
	})

	// A status drawer double-tap while already offline must not queue the same
	// target status twice.
	it('deduplicates a repeated status change already pending, by its natural key', () => {
		const result = enqueueEntry(
			[statusEntry({ id: 'first' })],
			statusEntry({ id: 'second', statusId: 'status-unavailable' }),
		)

		expect(result.accepted).toBe(true)
		expect(result.entries).toHaveLength(1)
		expect(result.entries[0]?.id).toBe('first')
	})

	it('does not deduplicate a status change targeting a different status', () => {
		const result = enqueueEntry(
			[statusEntry({ id: 'first', statusId: 'status-unavailable' })],
			statusEntry({ id: 'second', statusId: 'status-available' }),
		)

		expect(result.entries).toHaveLength(2)
	})

	// A `failed` entry already gave up — it is not "still trying", so a fresh attempt at
	// the same intent must be allowed to queue.
	it('does not deduplicate against an already-failed entry', () => {
		const result = enqueueEntry(
			[statusEntry({ id: 'first', status: 'failed' })],
			statusEntry({ id: 'second' }),
		)

		expect(result.entries).toHaveLength(2)
	})

	// Two POI creations are always distinct points, and two messages are two distinct
	// utterances — neither kind ever dedupes.
	it('never deduplicates poi-create entries', () => {
		const result = enqueueEntry([entry({ id: 'first' })], entry({ id: 'second' }))

		expect(result.entries).toHaveLength(2)
	})
})

describe('order', () => {
	// Three points placed along a route are expected in that order, and the PC's log
	// entries would otherwise be shuffled. The same guarantee now covers every kind.
	it('sends the oldest pending write first, whatever the array order', () => {
		const entries: OutboxEntry[] = [
			entry({ id: 'third', createdAt: 3000 }),
			statusEntry({ id: 'first', createdAt: 1000 }),
			arrivedEntry({ id: 'second', createdAt: 2000 }),
		]

		expect(nextToSend(entries)?.id).toBe('first')
		expect(nextToSend(markSent(entries, 'first'))?.id).toBe('second')
	})

	it('never picks an entry that is already in flight or has given up', () => {
		const entries = [
			entry({ id: 'in-flight', createdAt: 1000, status: 'sending' }),
			entry({ id: 'gave-up', createdAt: 1500, status: 'failed' }),
			entry({ id: 'waiting', createdAt: 2000 }),
		]

		expect(nextToSend(entries)?.id).toBe('waiting')
	})

	it('reports nothing to send when the outbox is empty', () => {
		expect(nextToSend([])).toBeNull()
	})

	// The field's one upstream channel written offline: three messages sent moments
	// apart in a dead zone must reach the PC in the order they were written, whatever order
	// they happen to sit in the persisted array.
	it('drains three messages written offline in the order they were written', () => {
		let entries: OutboxEntry[] = [
			messageEntry({ id: 'third', createdAt: 3000, text: 'On repart' }),
			messageEntry({ id: 'first', createdAt: 1000, text: 'On est en vallon' }),
			messageEntry({ id: 'second', createdAt: 2000, text: 'RAS pour le moment' }),
		]

		const order: string[] = []
		for (let next = nextToSend(entries); next; next = nextToSend(entries)) {
			order.push(next.id)
			entries = markSent(entries, next.id)
		}

		expect(order).toEqual(['first', 'second', 'third'])
	})
})

describe('what happens to an attempt', () => {
	it('counts attempts as it starts sending', () => {
		expect(markSending([entry()], entry().id)[0]).toMatchObject({ status: 'sending', attempts: 1 })
	})

	it('removes the entry once it reached the server', () => {
		expect(markSent([entry()], entry().id)).toHaveLength(0)
	})

	// No attempt cap: the whole point is that someone in a dead zone for an hour still
	// gets their writes through.
	it('puts a network failure back in the queue, uncapped', () => {
		let entries: OutboxEntry[] = [entry()]
		for (let attempt = 0; attempt < 25; attempt += 1) {
			entries = markRetryable(markSending(entries, entry().id), entry().id)
		}

		expect(entries[0]).toMatchObject({ status: 'pending', attempts: 25 })
		expect(nextToSend(entries)?.id).toBe(entry().id)
	})

	// Right revoked, Type/dispatch deleted meanwhile, Operation closed — retrying cannot
	// fix any of them, so it must stop rather than loop.
	it('stops a definitive failure and keeps why, without looping', () => {
		const entries = markFailed([entry()], entry().id, 'field.poiOutbox.failureForbidden')

		expect(entries[0]).toMatchObject({
			status: 'failed',
			failureReason: 'field.poiOutbox.failureForbidden',
		})
		expect(nextToSend(entries)).toBeNull()
	})
})

describe('cancelling', () => {
	it('lets its author drop a write that has not gone out', () => {
		const result = cancelEntry([entry()], entry().id)

		expect(result.cancelled).toBe(true)
		expect(result.entries).toHaveLength(0)
	})

	// Dropping it mid-flight is exactly how a write ends up applied server-side with
	// nothing left locally to reconcile it against.
	it('refuses to cancel a write that is already in flight', () => {
		const result = cancelEntry([entry({ status: 'sending' })], entry().id)

		expect(result.cancelled).toBe(false)
		expect(result.entries).toHaveLength(1)
	})

	it('acknowledging a definitive failure removes it', () => {
		expect(dismissFailed([entry({ status: 'failed' })], entry().id)).toHaveLength(0)
		// …but acknowledging is not a way to drop something still waiting to go.
		expect(dismissFailed([entry()], entry().id)).toHaveLength(1)
	})
})

describe('recovering from a killed app', () => {
	// The AC that drove the client-supplied id on the kinds that create a row: killed
	// between the request leaving and the response arriving, the outcome is unknown.
	// Resending is safe because the id was fixed first.
	it('re-queues a send that was interrupted, rather than losing or duplicating it', () => {
		const recovered = recoverInterruptedSends([
			entry({ id: 'interrupted', status: 'sending', attempts: 1 }),
			entry({ id: 'untouched', createdAt: 2000 }),
		])

		expect(recovered[0]).toMatchObject({ id: 'interrupted', status: 'pending', attempts: 1 })
		expect(recovered[1]).toMatchObject({ status: 'pending' })
	})

	it('leaves a definitive failure alone across a restart', () => {
		expect(recoverInterruptedSends([entry({ status: 'failed' })])[0]?.status).toBe('failed')
	})
})

// A `message-send` entry persisted before this ticket landed carries
// only `targetAssetId`, no `targetType` at all. A phone mid-upgrade with one already
// queued must not have it break the drain.
describe('migratePersistedOutboxEntries', () => {
	it('upgrades a legacy message-send entry to an explicit "asset" target', () => {
		const legacy = {
			id: 'legacy-1',
			kind: 'message-send' as const,
			operationId: 'op-1',
			targetAssetId: 'asset-1',
			text: 'Point tenu',
			createdAt: 1000,
			status: 'pending' as const,
			attempts: 0,
		}

		const [migrated] = migratePersistedOutboxEntries([legacy])

		expect(migrated).toMatchObject({
			kind: 'message-send',
			targetType: 'asset',
			targetAssetId: 'asset-1',
		})
	})

	it('leaves an already-migrated message-send entry untouched', () => {
		const current = messageEntry({
			targetType: 'team',
			targetAssetId: undefined,
			targetTeamId: 'team-1',
		})

		const [migrated] = migratePersistedOutboxEntries([current])

		expect(migrated).toEqual(current)
	})

	it('leaves every other kind untouched', () => {
		const original = entry()

		const [migrated] = migratePersistedOutboxEntries([original])

		expect(migrated).toEqual(original)
	})
})

describe('outboxMarkers', () => {
	it('marks every queued creation as unsynced, oldest first', () => {
		const markers = outboxMarkers([
			entry({ id: 'b', createdAt: 2000 }),
			entry({ id: 'a', createdAt: 1000 }),
		])

		expect(markers.map((marker) => marker.clientId)).toEqual(['a', 'b'])
		expect(markers.every((marker) => marker.unsynced)).toBe(true)
	})

	// A creation that will never go out on its own has to stay on screen until its author
	// deals with it, not disappear quietly.
	it('keeps drawing a definitively-failed creation, flagged as such', () => {
		const [marker] = outboxMarkers([entry({ status: 'failed' })])

		expect(marker).toMatchObject({ unsynced: true, failed: true })
	})

	// The other six kinds have no marker of their own; a mixed outbox must not leak
	// a status change or a message onto the map.
	it('ignores every non-POI kind', () => {
		expect(outboxMarkers([statusEntry(), arrivedEntry()])).toHaveLength(0)
	})
})
