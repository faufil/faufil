import type { OutboxEntry } from './poi-outbox'
import { type ProjectionPoi, type TourData, projectTour } from './tour-projection'

// The Tournée shown = the server's copy + the gestures still queued.

const NOW = '2026-12-28T08:00:00.000Z'
const poi = (id: string, lat: number): ProjectionPoi => ({
	id,
	name: `Point ${id}`,
	poiTypeId: 'type-1',
	lat,
	lon: 2,
	address: null,
})
const POIS = new Map([poi('a', 48), poi('b', 48.01), poi('c', 48.02)].map((p) => [p.id, p]))

const leg = (poiId: string, status: 'ok' | 'unreachable' = 'ok') => ({
	poiId,
	status,
	geometry:
		status === 'ok'
			? {
					type: 'LineString' as const,
					coordinates: [
						[2, 48],
						[2.001, 48.005],
					] as [number, number][],
				}
			: null,
	durationSeconds: status === 'ok' ? 600 : null,
	distanceMeters: status === 'ok' ? 1300 : null,
	ascentMeters: null,
	steps:
		status === 'ok'
			? [
					{
						type: 1,
						instruction: 'Tournez à droite',
						distance: 120,
						duration: 60,
						wayPoints: [0, 1],
					},
				]
			: [],
})
const stop = (id: string, poiId: string, rank: number) => ({
	id,
	operationId: 'op',
	assetId: 'asset-1',
	poiId,
	rank,
	pinned: false,
	createdByUserId: null,
	createdAt: NOW,
	updatedAt: NOW,
})
const dispatch = (id: string, poiId: string) => ({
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

function server(legB: ReturnType<typeof leg> = leg('b')): TourData {
	return {
		tours: [
			{
				assetId: 'asset-1',
				head: dispatch('d-a', 'a'),
				stops: [stop('s-b', 'b', 1), stop('s-c', 'c', 2)],
				legs: [legB, leg('c')],
			},
		],
		destination: {
			...dispatch('d-a', 'a'),
			poiName: 'Point a',
			poiTypeId: 'type-1',
			lat: 48,
			lon: 2,
			poiAddress: null,
		},
		routes: [],
	} as unknown as TourData
}

let clock = 1_000
const base = { operationId: 'op', status: 'pending' as const, attempts: 0 }
const arrived = (poiAssignmentId: string): OutboxEntry => ({
	...base,
	id: `arrive-${poiAssignmentId}`,
	createdAt: clock++,
	kind: 'poi-mark-arrived',
	poiAssignmentId,
	detected: true,
})
const advance = (id: string, poiId: string, fromDispatchId: string): OutboxEntry => ({
	...base,
	id,
	createdAt: clock++,
	kind: 'tour-advance',
	assetId: 'asset-1',
	poiId,
	fromDispatchId,
})

const project = (data: TourData, entries: OutboxEntry[]) =>
	projectTour({ ...data, assetId: 'asset-1', pois: POIS, entries })

describe('projectTour', () => {
	it('changes nothing with an empty queue', () => {
		expect(project(server(), [])).toBeNull()
	})

	it('ends the point reached when a point follows it: « Naviguer » comes next', () => {
		const result = project(server(), [arrived('d-a')])
		expect(result?.tours?.[0]?.head).toBeNull()
		expect(result?.destination).toBeNull()
		expect(result?.tours?.[0]?.stops.map((s) => s.poiId)).toEqual(['b', 'c'])
	})

	it('keeps the last point as it is: its arrival waits to be sent (planche 15)', () => {
		const data = server()
		const tour = data.tours?.[0]
		if (tour) tour.stops = []
		expect(project(data, [arrived('d-a')])).toBeNull()
	})

	it('makes the next point the destination, with its planned leg and instructions', () => {
		const result = project(server(), [arrived('d-a'), advance('d-b', 'b', 'd-a')])
		const tour = result?.tours?.[0]
		expect(tour?.head?.id).toBe('d-b')
		expect(tour?.head?.poiId).toBe('b')
		expect(tour?.stops.map((s) => [s.poiId, s.rank])).toEqual([['c', 1]])
		expect(tour?.legs?.map((l) => l.poiId)).toEqual(['c'])
		expect(result?.destination).toMatchObject({ id: 'd-b', poiId: 'b', poiName: 'Point b' })
		const route = result?.routes?.find((r) => r.poiAssignmentId === 'd-b')
		expect(route).toMatchObject({ status: 'ok', durationSeconds: 600, distanceMeters: 1300 })
		expect(route?.steps).toHaveLength(1)
	})

	it('draws a straight line without instructions toward a point with no path', () => {
		const result = project(server(leg('b', 'unreachable')), [
			arrived('d-a'),
			advance('d-b', 'b', 'd-a'),
		])
		const route = result?.routes?.find((r) => r.poiAssignmentId === 'd-b')
		expect(route?.geometry?.coordinates).toEqual([
			[2, 48],
			[2, 48.01],
		])
		expect(route?.steps).toEqual([])
		expect(route?.durationSeconds).toBeNull()
		// Not a route to follow: no deviation banner, no instruction (useMyRoute reads `ok` only).
		expect(route?.status).toBe('not_found')
	})

	it('chains three steps from a copy and a queue: the same Tournée after a restart', () => {
		const queue = [
			arrived('d-a'),
			advance('d-b', 'b', 'd-a'),
			arrived('d-b'),
			advance('d-c', 'c', 'd-b'),
		]
		const once = project(server(), queue)
		const again = project(server(), queue)
		expect(once?.tours?.[0]?.head?.id).toBe('d-c')
		expect(once?.tours?.[0]?.stops).toEqual([])
		expect(again).toEqual(once)
	})

	it('does not advance while the point in progress is not reached (the server would refuse)', () => {
		expect(project(server(), [advance('d-b', 'b', 'd-a')])).toBeNull()
	})

	it('leaves a gesture toward a point no longer in the Tournée to the server', () => {
		const data = server()
		const tour = data.tours?.[0]
		if (tour) tour.stops = [stop('s-c', 'c', 1)]
		const result = project(data, [arrived('d-a'), advance('d-b', 'b', 'd-a')])
		expect(result?.tours?.[0]?.head).toBeNull()
		expect(result?.tours?.[0]?.stops.map((s) => s.poiId)).toEqual(['c'])
	})

	it('ignores a gesture that failed', () => {
		const failed = { ...arrived('d-a'), status: 'failed' as const }
		expect(project(server(), [failed])).toBeNull()
	})
})
