import { EMPTY_TOUR_MEMORY, buildTourView, describeTourChange, nextTourMemory } from './tour-view'

const poi = (id: string, lat: number, lon: number) => ({ id, name: `POI ${id}`, lat, lon })
const pois = new Map([
	['a', poi('a', 45.0, 5.0)],
	['b', poi('b', 45.001, 5.0)],
	['c', poi('c', 45.002, 5.0)],
])
const stop = (id: string, poiId: string, rank: number, extra = {}) => ({
	id,
	poiId,
	rank,
	pinned: false,
	createdByUserId: 'pc',
	...extra,
})
const base = { pois, myUserId: 'me', from: { lat: 44.999, lon: 5.0 } }

describe('buildTourView', () => {
	it('hides a lone Dépêche still being driven', () => {
		const view = buildTourView({ ...base, head: { poiId: 'a', arrivedAt: null }, stops: [] })
		expect(view.phase).toBe('hidden')
	})

	it('lists the head first, then the planned POI, while rolling', () => {
		const view = buildTourView({
			...base,
			head: { poiId: 'a', arrivedAt: null },
			stops: [stop('s2', 'c', 2), stop('s1', 'b', 1)],
		})
		expect(view.phase).toBe('enRoute')
		expect(view.items.map((i) => [i.rank, i.poiId, i.state])).toEqual([
			[1, 'a', 'current'],
			[2, 'b', 'planned'],
			[3, 'c', 'planned'],
		])
		expect(view.next).toBeNull()
		// each distance is measured from the previous point
		expect(view.items[1]?.distanceMeters).toBeGreaterThan(100)
		expect(view.items[1]?.distanceMeters).toBeLessThan(120)
	})

	it('offers the next POI once the head is reached', () => {
		const view = buildTourView({
			...base,
			head: { poiId: 'a', arrivedAt: '2026-12-21T10:00:00Z' },
			stops: [stop('s1', 'b', 1)],
		})
		expect(view.phase).toBe('canAdvance')
		expect(view.items.map((i) => i.state)).toEqual(['reached', 'next'])
		expect(view.next?.poiId).toBe('b')
	})

	it('offers the next POI when the Dépêche was cancelled, measuring from the crew fix', () => {
		const view = buildTourView({ ...base, head: null, stops: [stop('s1', 'b', 1)] })
		expect(view.phase).toBe('canAdvance')
		expect(view.items).toHaveLength(1)
		expect(view.items[0]?.state).toBe('next')
		expect(view.items[0]?.rank).toBe(1)
		expect(view.items[0]?.distanceMeters).toBeGreaterThan(100)
	})

	it('gives the Dépêche id to the head in progress only, to end it', () => {
		const rolling = buildTourView({
			...base,
			head: { poiId: 'a', arrivedAt: null, dispatchId: 'd1' },
			stops: [stop('s1', 'b', 1)],
		})
		expect(rolling.items.map((i) => i.dispatchId)).toEqual(['d1', null])
		const reached = buildTourView({
			...base,
			head: { poiId: 'a', arrivedAt: '2026-12-21T10:00:00Z', dispatchId: 'd1' },
			stops: [stop('s1', 'b', 1)],
		})
		expect(reached.items.map((i) => i.dispatchId)).toEqual([null, null])
	})

	it('says the Tournée is finished once the last head is reached', () => {
		const view = buildTourView({
			...base,
			head: { poiId: 'a', arrivedAt: '2026-12-21T10:00:00Z' },
			stops: [],
			wasTour: true,
		})
		expect(view.phase).toBe('finished')
		expect(view.next).toBeNull()
	})

	it('treats the arrival of a lone Dépêche as an ordinary arrival, not a finished Tournée', () => {
		const view = buildTourView({
			...base,
			head: { poiId: 'a', arrivedAt: '2026-12-21T10:00:00Z' },
			stops: [],
		})
		expect(view.phase).toBe('hidden')
	})

	it("tags where a stop came from before its pin, and not the crew's own", () => {
		const view = buildTourView({
			...base,
			head: null,
			stops: [
				stop('s1', 'a', 1, { pinned: true, createdByUserId: null }),
				stop('s2', 'b', 2),
				stop('s3', 'c', 3, { createdByUserId: 'me', pinned: true }),
				stop('s4', 'd', 4, { createdByUserId: null }),
			],
		})
		expect(view.items.map((i) => i.tag)).toEqual(['pinned', 'added', 'pinned', null])
	})

	it('keeps a row, without name or distance, for a POI missing from the list', () => {
		const view = buildTourView({ ...base, head: null, stops: [stop('s1', 'zz', 1)] })
		expect(view.items[0]).toMatchObject({ poiId: 'zz', name: null, distanceMeters: null })
	})
})

describe('describeTourChange', () => {
	const head = (poiId: string, arrivedAt: string | null = null) => ({ poiId, arrivedAt })
	it('counts POI added after the current one', () => {
		const prev = { head: head('a'), stops: [] }
		const next = { head: head('a'), stops: [stop('s1', 'b', 1), stop('s2', 'c', 2)] }
		expect(describeTourChange(prev, next)).toEqual({ added: 2, removed: 0, reordered: false })
	})

	it('counts a removed planned POI', () => {
		const prev = { head: head('a'), stops: [stop('s1', 'b', 1), stop('s2', 'c', 2)] }
		const next = { head: head('a'), stops: [stop('s2', 'c', 1)] }
		expect(describeTourChange(prev, next)).toEqual({ added: 0, removed: 1, reordered: false })
	})

	it('detects a reorder', () => {
		const prev = { head: head('a'), stops: [stop('s1', 'b', 1), stop('s2', 'c', 2)] }
		const next = { head: head('a'), stops: [stop('s2', 'c', 1), stop('s1', 'b', 2)] }
		expect(describeTourChange(prev, next)).toEqual({ added: 0, removed: 0, reordered: true })
	})

	it('ignores a planned POI becoming the head', () => {
		const prev = { head: head('a', 'x'), stops: [stop('s1', 'b', 1), stop('s2', 'c', 2)] }
		const next = { head: head('b'), stops: [stop('s2', 'c', 1)] }
		expect(describeTourChange(prev, next)).toBeNull()
	})

	it('returns null when nothing moved', () => {
		const snapshot = { head: head('a'), stops: [stop('s1', 'b', 1)] }
		expect(describeTourChange(snapshot, snapshot)).toBeNull()
	})
})

type Head = { poiId: string | null; arrivedAt: string | null } | null
describe('nextTourMemory', () => {
	const run = (steps: [string | null, Head, number][]) => {
		let memory = EMPTY_TOUR_MEMORY
		const seen: boolean[] = []
		for (const [assetId, h, count] of steps) {
			memory = nextTourMemory(memory, assetId, h, count)
			seen.push(memory.wasTour)
		}
		return seen
	}

	it('stays a Tournée while its last stop becomes the head', () => {
		expect(
			run([
				['m', { poiId: 'a', arrivedAt: '2026-01-01' }, 1],
				['m', { poiId: 'b', arrivedAt: null }, 0],
				['m', { poiId: 'b', arrivedAt: '2026-01-02' }, 0],
			]),
		).toEqual([true, true, true])
	})

	it('forgets the Tournée once it is over and a lone Dépêche takes the head', () => {
		expect(
			run([
				['m', { poiId: 'a', arrivedAt: null }, 1],
				['m', { poiId: 'b', arrivedAt: '2026-01-02' }, 0],
				['m', { poiId: 'c', arrivedAt: null }, 0],
			]),
		).toEqual([true, true, false])
	})

	it('forgets it when the Moyen has no head and no stops', () => {
		expect(
			run([
				['m', { poiId: 'a', arrivedAt: null }, 2],
				['m', null, 0],
			]),
		).toEqual([true, false])
	})

	it('starts over when the Moyen changes', () => {
		expect(
			run([
				['m1', { poiId: 'a', arrivedAt: null }, 2],
				['m2', { poiId: 'x', arrivedAt: '2026-01-02' }, 0],
			]),
		).toEqual([true, false])
	})
})
