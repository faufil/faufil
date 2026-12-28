import { describe, expect, it } from 'vitest'

import {
	type TripView,
	extendPath,
	gapLines,
	placeNear,
	toTripView,
	tripBounds,
	tripDays,
	tripTimeline,
} from './asset-sheet-trip-view'

const at = (hours: number, minutes: number) => new Date(2026, 11, 24, hours, minutes)
const DISPATCH_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
const CITERNE_SALLIERES = { name: 'Citerne de Sallières', lat: 44.7, lon: 5.4 }
const CITERNE_LAVAL = { name: 'Citerne de Laval', lat: 44.65, lon: 5.45 }

function trip(over: Partial<TripView>): TripView {
	return {
		id: DISPATCH_ID,
		dispatched: true,
		startedAt: at(11, 14),
		endedAt: at(13, 32),
		destinationName: 'Citerne de Laval',
		distanceMeters: 8200,
		stops: [],
		gaps: [],
		planned: null,
		...over,
	}
}

describe('the Trajets tab, pure part', () => {
	it('tells a Dépêche from an undispatched Trajet by its id, and reads string dates', () => {
		const raw = {
			id: '2026-12-24T12:52:00.000Z',
			startedAt: '2026-12-24T12:52:00.000Z',
			endedAt: null,
			destination: null,
			distanceMeters: 4700,
			stops: [],
			gaps: [],
			planned: null,
		} as unknown as Parameters<typeof toTripView>[0]
		const view = toTripView(raw)
		expect(view.dispatched).toBe(false)
		expect(view.startedAt).toEqual(new Date('2026-12-24T12:52:00.000Z'))
		expect(toTripView({ ...raw, id: DISPATCH_ID }).dispatched).toBe(true)
	})

	it('reads local days, most recent first, 24 hours at most', () => {
		const days = tripDays(at(15, 35), 2)
		expect(days[0]).toEqual({ since: new Date(2026, 11, 24), until: new Date(2026, 11, 25) })
		expect(days[1]?.since).toEqual(new Date(2026, 11, 23))
		for (const day of days) {
			expect(day.until.getTime() - day.since.getTime()).toBeLessThanOrEqual(86_400_000)
		}
	})

	it('names a point after the POI within 50 m, otherwise nothing', () => {
		const places = [CITERNE_SALLIERES, { name: 'Sans lieu', lat: null, lon: null }]
		expect(placeNear(places, [5.4002, 44.7002])).toBe('Citerne de Sallières')
		expect(placeNear(places, [5.41, 44.71])).toBeNull()
		expect(placeNear(places, undefined)).toBeNull()
	})

	it('a Dépêche with a stop: departure, stop, arrival at its destination', () => {
		const entries = tripTimeline(
			trip({
				stops: [{ startedAt: at(12, 20), durationSeconds: 720, poiName: null, at: [5.42, 44.68] }],
			}),
			[
				[
					[5.4, 44.7],
					[5.45, 44.65],
				],
			],
			[CITERNE_SALLIERES, CITERNE_LAVAL],
			null,
		)
		expect(entries).toEqual([
			{ kind: 'departure', at: at(11, 14), name: 'Citerne de Sallières' },
			{ kind: 'stop', at: at(12, 20), name: null, durationSeconds: 720 },
			{ kind: 'arrival', at: at(13, 32), name: 'Citerne de Laval' },
		])
	})

	it('an undispatched Trajet with a gap ends at the POI it reached', () => {
		const entries = tripTimeline(
			trip({
				dispatched: false,
				destinationName: null,
				startedAt: at(13, 52),
				endedAt: at(15, 8),
				gaps: [{ startedAt: at(14, 21), endedAt: at(14, 34) }],
			}),
			[[[5.45, 44.65]], [[5.45, 44.65]]],
			[CITERNE_LAVAL],
			null,
		)
		expect(entries.map((entry) => entry.kind)).toEqual(['departure', 'gap', 'arrival'])
		expect(entries[1]).toEqual({ kind: 'gap', at: at(14, 21), durationSeconds: 780 })
		expect(entries[2]).toMatchObject({ name: 'Citerne de Laval' })
	})

	it('a Trajet in progress ends at the current position', () => {
		const entries = tripTimeline(trip({ endedAt: null }), [], [], at(15, 41))
		expect(entries.at(-1)).toEqual({ kind: 'current', at: at(15, 41) })
	})

	it('dots each gap from the end of one piece to the start of the next', () => {
		const pieces: [number, number][][] = [
			[
				[0, 0],
				[1, 1],
			],
			[
				[2, 2],
				[3, 3],
			],
		]
		expect(gapLines(pieces)).toEqual([
			[
				[1, 1],
				[2, 2],
			],
		])
		expect(tripBounds([{ color: '#000', pieces, planned: null, marks: [] }])).toEqual([
			[0, 0],
			[3, 3],
		])
		expect(tripBounds([])).toBeNull()
	})

	it('extends the last piece with the readings received since', () => {
		expect(extendPath([[[0, 0]], [[1, 1]]], [[2, 2]])).toEqual([
			[[0, 0]],
			[
				[1, 1],
				[2, 2],
			],
		])
		expect(extendPath([], [[2, 2]])).toEqual([])
	})
})
