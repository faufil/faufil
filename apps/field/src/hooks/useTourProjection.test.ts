import { QueryClient } from '@tanstack/react-query'

import type { OutboxEntry } from '../lib/poi-outbox'
import { createTourProjector } from './useTourProjection'

jest.mock('../lib/trpc', () => ({ useTRPC: () => ({}) }))

// The projected Tournée written into the cache, the server's answers kept aside.

const NOW = '2026-12-28T08:00:00.000Z'
const KEYS = { tours: ['tours'], destination: ['destination'], routes: ['routes'], pois: ['pois'] }
const POIS = [
	{ id: 'a', name: 'A', poiTypeId: 't', lat: 48, lon: 2, address: null },
	{ id: 'b', name: 'B', poiTypeId: 't', lat: 48.01, lon: 2, address: null },
]
const head = (id: string, poiId: string) => ({
	id,
	operationId: 'op',
	poiId,
	targetAssetId: null,
	assetId: 'asset-1',
	startedAt: NOW,
	endedAt: null,
	acknowledgedAt: NOW,
	arrivedAt: null,
	initialDistanceMeters: null,
	createdAt: NOW,
	updatedAt: NOW,
})
const stopB = {
	id: 's-b',
	operationId: 'op',
	assetId: 'asset-1',
	poiId: 'b',
	rank: 1,
	pinned: false,
	createdByUserId: null,
	createdAt: NOW,
	updatedAt: NOW,
}
const serverTours = (withStop = true) => [
	{ assetId: 'asset-1', head: head('d-a', 'a'), stops: withStop ? [stopB] : [], legs: [] },
]
const base = { operationId: 'op', status: 'pending' as const, attempts: 0 }
const QUEUE: OutboxEntry[] = [
	{ ...base, id: 'arr', createdAt: 1, kind: 'poi-mark-arrived', poiAssignmentId: 'd-a' },
	{
		...base,
		id: 'd-b',
		createdAt: 2,
		kind: 'tour-advance',
		assetId: 'asset-1',
		poiId: 'b',
		fromDispatchId: 'd-a',
	},
]

const clients: QueryClient[] = []
afterEach(() => {
	for (const client of clients.splice(0)) client.clear() // its gc timers would hold Jest open
})

function setUp() {
	const queryClient = new QueryClient()
	clients.push(queryClient)
	queryClient.setQueryData(KEYS.pois, POIS)
	queryClient.setQueryData(KEYS.tours, serverTours())
	queryClient.setQueryData(KEYS.destination, null)
	queryClient.setQueryData(KEYS.routes, [])
	const projector = createTourProjector(queryClient, KEYS, 'asset-1')
	const tour = () => queryClient.getQueryData<ReturnType<typeof serverTours>>(KEYS.tours)?.[0]
	return { queryClient, projector, tour }
}

describe('createTourProjector', () => {
	it('writes the gestures over the server answer, and writes nothing more for the same inputs', () => {
		const { queryClient, projector, tour } = setUp()
		projector.apply(QUEUE)
		expect(tour()?.head?.id).toBe('d-b')
		const set = jest.spyOn(queryClient, 'setQueryData')
		projector.apply(QUEUE)
		expect(set).not.toHaveBeenCalled()
	})

	it('projects again over a new server answer, and gives the answer back once the queue is empty', () => {
		const { queryClient, projector, tour } = setUp()
		projector.apply(QUEUE)
		// A refetch while the queue still waits: the server has not seen the gestures.
		queryClient.setQueryData(KEYS.tours, serverTours())
		projector.answered('tours')
		projector.apply(QUEUE)
		expect(tour()?.head?.id).toBe('d-b')

		projector.apply([])
		expect(tour()?.head?.id).toBe('d-a')
	})

	it('keeps a server answer equal to the projection, once the queue has gone', () => {
		const { queryClient, projector, tour } = setUp()
		projector.apply(QUEUE)
		const projected = tour()
		// The server applied the gestures: its answer is the projection (same object kept).
		queryClient.setQueryData(KEYS.tours, [{ ...projected }])
		projector.answered('tours')
		projector.apply([])
		expect(tour()?.head?.id).toBe('d-b')
	})
})
