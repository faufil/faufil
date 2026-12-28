import { describe, expect, it } from 'vitest'

import { findDeparture } from './tour-departure'

// Leaving a reached POI: within 50 m, then two readings in a row past 75 m.
const POI = { lat: 48.85, lon: 2.35 }
const AT_POI = POI
const AT_60_M = { lat: 48.85054, lon: 2.35 }
const AT_100_M = { lat: 48.8509, lon: 2.35 }

const start = new Date('2026-12-23T10:00:00Z')
const at = (seconds: number) => new Date(start.getTime() + seconds * 1000)
const dispatch = { startedAt: start, arrivedAt: at(10) }

function trail(...points: Array<[{ lat: number; lon: number }, number]>) {
	return points.map(([point, seconds]) => ({ ...point, capturedAt: at(seconds) }))
}

describe('findDeparture', () => {
	it('is the second reading past 75 m in a row, after coming within 50 m', () => {
		const points = trail([AT_POI, 10], [AT_POI, 20], [AT_100_M, 30], [AT_100_M, 40])
		expect(findDeparture(points, POI, dispatch)?.capturedAt).toEqual(at(40))
	})

	it('needs two readings: one past 75 m is not a departure', () => {
		expect(findDeparture(trail([AT_POI, 10], [AT_100_M, 30]), POI, dispatch)).toBeUndefined()
	})

	it('ignores readings between 50 and 75 m, and they break the streak', () => {
		expect(
			findDeparture(trail([AT_POI, 10], [AT_60_M, 20], [AT_60_M, 30]), POI, dispatch),
		).toBeUndefined()
		expect(
			findDeparture(
				trail([AT_POI, 10], [AT_100_M, 20], [AT_60_M, 30], [AT_100_M, 40]),
				POI,
				dispatch,
			),
		).toBeUndefined()
	})

	it('needs the Moyen to have come within 50 m: an arrival declared from afar is not left', () => {
		const points = trail([AT_100_M, 5], [AT_100_M, 20], [AT_100_M, 30])
		expect(findDeparture(points, POI, dispatch)).toBeUndefined()
	})

	it('only counts far readings once arrived, and nothing before the Dépêche started', () => {
		const beforeStart = { ...AT_POI, capturedAt: new Date(start.getTime() - 60_000) }
		expect(
			findDeparture([beforeStart, ...trail([AT_100_M, 20], [AT_100_M, 30])], POI, dispatch),
		).toBeUndefined()
		const passedBy = trail([AT_POI, 2], [AT_100_M, 4], [AT_100_M, 6], [AT_100_M, 20])
		expect(findDeparture(passedBy, POI, dispatch)).toBeUndefined()
	})

	it('reads the readings in capture order, whatever order they come in', () => {
		const points = trail([AT_100_M, 40], [AT_POI, 10], [AT_100_M, 30])
		expect(findDeparture(points, POI, dispatch)?.capturedAt).toEqual(at(40))
	})
})
