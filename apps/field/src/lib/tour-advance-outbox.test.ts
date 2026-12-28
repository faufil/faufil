// Imported first: its AsyncStorage mock must register before the store loads the real one.
import './async-storage-fake.test-helpers'

import { TOUR_GESTURE_ABANDONED } from '@faufil/domain'

import type { OutboxTrpcClient } from './outbox-send'
import { type OutboxEntry, enqueueEntry, nextToSend } from './poi-outbox'
import { readPoiOutbox, writePoiOutbox } from './poi-outbox-store'
import {
	dropAbandoned,
	onTourGestureAbandoned,
	renameDispatch,
	sendTourAdvance,
} from './tour-advance-outbox'

// « Naviguer » in the outbox, and what its answer does to the queue.

let clock = 1_000
const base = { operationId: 'op', status: 'pending' as const, attempts: 0 }
const arrived = (poiAssignmentId: string): OutboxEntry => ({
	...base,
	id: `arrive-${poiAssignmentId}`,
	createdAt: clock++,
	kind: 'poi-mark-arrived',
	poiAssignmentId,
})
const advance = (id: string, poiId: string, fromDispatchId: string) =>
	({
		...base,
		id,
		createdAt: clock++,
		kind: 'tour-advance',
		assetId: 'asset-1',
		poiId,
		fromDispatchId,
	}) as const
const sos = (): OutboxEntry => ({ ...base, id: 'sos', createdAt: clock++, kind: 'sos-raise' })

const QUEUE = [
	arrived('d-a'),
	advance('d-b', 'b', 'd-a'),
	arrived('d-b'),
	advance('d-c', 'c', 'd-b'),
	arrived('d-c'),
]

describe('the queue behind « Naviguer »', () => {
	it('sends a pending SOS before the gestures queued earlier', () => {
		expect(nextToSend([...QUEUE, sos()])?.kind).toBe('sos-raise')
	})

	it('takes a second « Naviguer » from the same point as the same gesture', () => {
		const first = advance('d-b', 'b', 'd-a')
		const second = advance('d-x', 'b', 'd-a')
		expect(enqueueEntry([first], second).entries).toEqual([first])
	})

	it('gives what followed the server’s own Dépêche', () => {
		const renamed = renameDispatch(QUEUE, 'd-b', 'server-b')
		expect(
			renamed.map((entry) => ('poiAssignmentId' in entry ? entry.poiAssignmentId : null)),
		).toEqual(['d-a', null, 'server-b', null, 'd-c'])
		expect(renamed[3]).toMatchObject({ fromDispatchId: 'server-b' })
	})

	it('drops what followed an abandoned gesture, down the chain, and nothing else', () => {
		const kept = dropAbandoned([...QUEUE, sos()], 'd-b')
		expect(kept.map((entry) => entry.id)).toEqual(['arrive-d-a', 'd-b', 'sos'])
	})
})

describe('sendTourAdvance', () => {
	beforeEach(async () => {
		await writePoiOutbox([...QUEUE])
	})

	function client(answer: () => Promise<{ id: string }>) {
		const mutate = jest.fn(answer)
		return { mutate, trpc: { tour: { advance: { mutate } } } as unknown as OutboxTrpcClient }
	}

	it('sends the gesture with its time, and renames what follows after the server’s passage', async () => {
		const { mutate, trpc } = client(async () => ({ id: 'server-b' }))
		const entry = QUEUE[1] as ReturnType<typeof advance>
		await sendTourAdvance(trpc, entry)
		expect(mutate).toHaveBeenCalledWith({
			assetId: 'asset-1',
			id: 'd-b',
			poiId: 'b',
			fromDispatchId: 'd-a',
			startedAt: new Date(entry.createdAt),
		})
		expect(readPoiOutbox()[2]).toMatchObject({ poiAssignmentId: 'server-b' })
	})

	it('settles an abandoned gesture: what follows goes, the crew is told once', async () => {
		const abandoned = Object.assign(new Error(TOUR_GESTURE_ABANDONED), {
			data: { code: 'CONFLICT', httpStatus: 409 },
		})
		const { trpc } = client(async () => {
			throw abandoned
		})
		const told = jest.fn()
		const stop = onTourGestureAbandoned(told)
		await sendTourAdvance(trpc, QUEUE[1] as ReturnType<typeof advance>)
		await sendTourAdvance(trpc, QUEUE[1] as ReturnType<typeof advance>)
		stop()
		expect(readPoiOutbox().map((entry) => entry.id)).toEqual(['arrive-d-a', 'd-b'])
		expect(told).toHaveBeenCalledTimes(1)
	})

	it('fails a refused gesture as one refusal: what waits behind it goes with it', async () => {
		const { trpc } = client(async () => {
			throw Object.assign(new Error('paused'), { data: { code: 'BAD_REQUEST', httpStatus: 400 } })
		})
		await expect(sendTourAdvance(trpc, QUEUE[1] as ReturnType<typeof advance>)).rejects.toThrow(
			'paused',
		)
		expect(readPoiOutbox().map((entry) => entry.id)).toEqual(['arrive-d-a', 'd-b'])
	})

	it('keeps the whole queue when the network fails: it will be sent again', async () => {
		const { trpc } = client(async () => {
			throw new TypeError('Network request failed')
		})
		await expect(sendTourAdvance(trpc, QUEUE[1] as ReturnType<typeof advance>)).rejects.toThrow()
		expect(readPoiOutbox()).toHaveLength(QUEUE.length)
	})
})
