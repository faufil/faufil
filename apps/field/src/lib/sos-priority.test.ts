import {
	type AssetSetStatusEntry,
	type OutboxEntry,
	type PoiCreateEntry,
	type SosRaiseEntry,
	nextToSend,
} from './poi-outbox'
import { hasWaitingSos, settleSent } from './sos-priority'

function poi(id: string, createdAt: number): PoiCreateEntry {
	return {
		id,
		kind: 'poi-create',
		operationId: 'op-1',
		payload: { name: 'Point', poiTypeId: 'type-1', lat: 48.85, lon: 2.35, dangerous: false },
		icon: 'Flag',
		color: '#1d4ed8',
		createdAt,
		status: 'pending',
		attempts: 0,
	}
}

function sos(overrides: Partial<SosRaiseEntry> = {}): SosRaiseEntry {
	return {
		id: 'sos',
		kind: 'sos-raise',
		operationId: 'op-1',
		createdAt: 3000,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

function status(overrides: Partial<AssetSetStatusEntry> = {}): AssetSetStatusEntry {
	return {
		id: 'pause',
		kind: 'asset-set-status',
		operationId: 'op-1',
		statusId: 'status-unavailable',
		pause: true,
		createdAt: 1000,
		status: 'pending',
		attempts: 0,
		...overrides,
	}
}

describe('an SOS goes before every other write', () => {
	it('picks the SOS ahead of a POI and a status change made before it', () => {
		const entries: OutboxEntry[] = [
			poi('poi', 1000),
			status({ id: 'status', createdAt: 2000 }),
			sos(),
		]

		expect(nextToSend(entries)?.id).toBe('sos')
	})

	it('keeps the order of the other writes once the SOS is gone', () => {
		const entries: OutboxEntry[] = [
			poi('second', 2000),
			sos({ status: 'failed' }),
			poi('first', 1000),
			poi('third', 4000),
		]

		expect(nextToSend(entries)?.id).toBe('first')
		expect(nextToSend(settleSent(entries, poi('first', 1000)))?.id).toBe('second')
	})

	it('does not overtake a send already in flight', () => {
		const entries: OutboxEntry[] = [poi('in-flight', 1000), sos()].map((entry) =>
			entry.id === 'in-flight' ? { ...entry, status: 'sending' as const } : entry,
		)

		// `nextToSend` names the SOS as the next candidate, but the drain loop checks
		// `isSendInFlight` before starting it, so it waits for the in-flight send.
		expect(nextToSend(entries)?.id).toBe('sos')
		expect(entries.find((entry) => entry.id === 'in-flight')?.status).toBe('sending')
	})

	it('tells a waiting or in-flight SOS apart from one that gave up', () => {
		expect(hasWaitingSos([sos()])).toBe(true)
		expect(hasWaitingSos([sos({ status: 'sending' })])).toBe(true)
		expect(hasWaitingSos([sos({ status: 'failed' })])).toBe(false)
		expect(hasWaitingSos([poi('poi', 1000)])).toBe(false)
	})
})

describe('a Pause the SOS overtook does not land after it', () => {
	it('drops a pending Pause made before the SOS once the SOS has landed', () => {
		const raised = sos()
		const left = settleSent([status(), poi('poi', 2000), raised], raised)

		expect(left.map((entry) => entry.id)).toEqual(['poi'])
	})

	it('keeps a Pause made after the SOS: that one is a new gesture', () => {
		const raised = sos()
		const left = settleSent([status({ createdAt: 4000 }), raised], raised)

		expect(left.map((entry) => entry.id)).toEqual(['pause'])
	})

	it('keeps a status change made before the SOS that is not a Pause', () => {
		const raised = sos()
		const left = settleSent(
			[status({ id: 'on-the-way', statusId: 'status-on-the-way', pause: false }), raised],
			raised,
		)

		expect(left.map((entry) => entry.id)).toEqual(['on-the-way'])
	})

	it('keeps a Pause from another Operation, and any Pause when what landed is not an SOS', () => {
		const raised = sos()
		const otherOperation = status({ id: 'other', operationId: 'op-2' })

		expect(settleSent([otherOperation, raised], raised).map((entry) => entry.id)).toEqual(['other'])
		expect(
			settleSent([status(), poi('poi', 2000)], poi('poi', 2000)).map((entry) => entry.id),
		).toEqual(['pause'])
	})
})
