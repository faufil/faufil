import type { CrewContributor, CrewReading } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { findCrewDeparture } from './crew-departure'

// A crew leaves a POI when its last person has left, each judged on its
// own readings.
const POI = { lat: 44.75, lon: 5.37 }
const METERS_PER_DEGREE_LAT = 111_320
const north = (meters: number) => ({ lat: POI.lat + meters / METERS_PER_DEGREE_LAT, lon: POI.lon })

const start = new Date('2026-12-24T10:00:00Z')
const at = (seconds: number) => new Date(start.getTime() + seconds * 1000)
const dispatch = { startedAt: start, arrivedAt: at(10) }

function person(key: string, ...points: Array<[number, number]>): CrewContributor {
	const readings: Array<CrewReading> = points.map(([meters, seconds]) => ({
		...north(meters),
		accuracy: 10,
		heading: null,
		speed: null,
		capturedAt: at(seconds),
	}))
	return { key, readings }
}

describe('findCrewDeparture', () => {
	it('waits for the last person on site: one leaving while another stays starts nothing', () => {
		const leaver = person('user:a', [0, 10], [300, 30], [300, 40], [300, 50], [300, 60])
		const stayer = person('user:b', [0, 10], [0, 35], [0, 45])
		expect(findCrewDeparture([leaver, stayer], POI, dispatch)).toBeUndefined()

		const last = person('user:b', [0, 10], [0, 35], [0, 45], [300, 55], [300, 65])
		const departure = findCrewDeparture([leaver, last], POI, dispatch)
		expect(departure?.key).toBe('user:b')
		expect(departure?.reading.capturedAt).toEqual(at(65))
	})

	it('needs two readings in a row past 75 m for each person', () => {
		const leaver = person('user:a', [0, 10], [300, 30], [300, 40], [300, 70])
		const oneFar = person('user:b', [0, 10], [0, 50], [300, 60])
		expect(findCrewDeparture([leaver, oneFar], POI, dispatch)).toBeUndefined()
	})

	it('counts coming within 50 m from anyone: a dispersed centre may never get there', () => {
		// The centre stays about 150 m away; one person reached the POI.
		const reached = person('user:a', [0, 10], [300, 30], [300, 40])
		const waiting = person('user:b', [300, 10], [300, 20], [300, 30], [300, 40])
		expect(findCrewDeparture([reached, waiting], POI, dispatch)?.reading.capturedAt).toEqual(at(40))
	})

	it('lets a silent person left on site hold the departure 30 minutes at most', () => {
		const minute = 60
		// A walks off; B sends its last reading from the POI while A is already 300 m away.
		const walker = person(
			'user:a',
			[0, 10],
			...Array.from({ length: 40 }, (_, i): [number, number] => [300, (i + 1) * minute]),
		)
		const silent = person('user:b', [0, 10], [0, minute + 5])
		const departure = findCrewDeparture([walker, silent], POI, dispatch)
		// B's place lapses 30 minutes after its last reading: A's next reading completes it.
		expect(departure?.key).toBe('user:a')
		expect(departure?.reading.capturedAt).toEqual(at(32 * minute))
	})

	it('does not wait for a silent person who stayed with the group', () => {
		const leaver = person('user:a', [0, 10], [0, 20], [300, 200], [300, 210])
		const silent = person('user:b', [0, 10], [0, 20])
		expect(findCrewDeparture([leaver, silent], POI, dispatch)?.reading.capturedAt).toEqual(at(210))
	})
})
