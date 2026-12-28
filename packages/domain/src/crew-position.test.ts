import { describe, expect, it } from 'vitest'

import {
	CREW_MUTED_PLACE_MAX_MS,
	type CrewContributor,
	type CrewReading,
	areSeparated,
	computeCrewPosition,
	latestCrewReadingAt,
	mutedCrewReadings,
} from './crew-position'
import { haversineDistanceMeters } from './geo'

// The specified scenarios, played as a sequence of readings. Each contributor reports on
// its own schedule; the Moyen is judged at every new reading, from the readings
// received so far, exactly as the server recomputes it.

const ORIGIN = { lat: 44.75, lon: 5.37 }
const METERS_PER_DEGREE_LAT = 111_320
const T0 = new Date('2026-12-24T08:00:00Z').getTime()

function offset(northMeters: number, eastMeters: number) {
	return {
		lat: ORIGIN.lat + northMeters / METERS_PER_DEGREE_LAT,
		lon: ORIGIN.lon + eastMeters / (METERS_PER_DEGREE_LAT * Math.cos((ORIGIN.lat * Math.PI) / 180)),
	}
}

interface Phone {
	key: string
	// Seconds after T0 of every reading this phone sends.
	sendsAt: Array<number>
	at: (seconds: number) => { north: number; east: number }
	speed: number | null
	accuracy?: (index: number) => number
}

function readingsOf(phone: Phone): Array<CrewReading> {
	return phone.sendsAt.map((seconds, index) => {
		const { north, east } = phone.at(seconds)
		return {
			...offset(north, east),
			accuracy: phone.accuracy?.(index) ?? 10,
			heading: phone.speed === null ? null : 0,
			speed: phone.speed,
			capturedAt: new Date(T0 + seconds * 1000),
		}
	})
}

function every(stepSeconds: number, from: number, until: number): Array<number> {
	const out: Array<number> = []
	for (let t = from; t <= until; t += stepSeconds) out.push(t)
	return out
}

// Judges the Moyen at each reading instant from `fromSeconds` on, seeing only the
// readings captured by then.
function play(phones: Array<Phone>, fromSeconds = 0) {
	const all = phones.map((phone) => ({ key: phone.key, readings: readingsOf(phone) }))
	const instants = [...new Set(all.flatMap((c) => c.readings.map((r) => r.capturedAt.getTime())))]
		.filter((ms) => ms >= T0 + fromSeconds * 1000)
		.sort((a, b) => a - b)
	return instants.map((ms) => {
		const seen: Array<CrewContributor> = all.map((c) => ({
			key: c.key,
			readings: c.readings.filter((r) => r.capturedAt.getTime() <= ms),
		}))
		const judgedAt = latestCrewReadingAt(seen) as Date
		const result = computeCrewPosition(seen, judgedAt)
		if (!result) throw new Error('no position')
		return { seconds: (ms - T0) / 1000, ...result }
	})
}

function maxMoveMeters(steps: Array<{ lat: number; lon: number }>): number {
	let max = 0
	for (let i = 1; i < steps.length; i += 1) {
		max = Math.max(max, haversineDistanceMeters(steps[i - 1], steps[i]))
	}
	return max
}

// Three corners of a triangle with 600 m sides, around ORIGIN.
const CORNER_RADIUS = 600 / Math.sqrt(3)
function corner(index: number) {
	const angle = (index * 2 * Math.PI) / 3
	return () => ({ north: CORNER_RADIUS * Math.cos(angle), east: CORNER_RADIUS * Math.sin(angle) })
}

describe('computeCrewPosition', () => {
	it('returns the single contributor reading as is', () => {
		const reading: CrewReading = {
			lat: 48.7,
			lon: 2.3,
			accuracy: 12,
			heading: 90,
			speed: 3,
			capturedAt: new Date(T0),
		}
		const result = computeCrewPosition([{ key: 'user:a', readings: [reading] }], new Date(T0))
		expect(result).toMatchObject({
			lat: 48.7,
			lon: 2.3,
			accuracy: 12,
			heading: 90,
			speed: 3,
			dispersed: false,
			lastCapturedAt: reading.capturedAt,
		})
		expect(result?.places).toEqual([{ key: 'user:a', reading, muted: false }])
	})

	it('gives nothing when no reading counts at the judged instant', () => {
		const reading = readingsOf({ key: 'a', sendsAt: [0], at: corner(0), speed: 0 })[0]
		// Its only reading is 10 minutes older and nobody else to be apart from. The
		// server never judges like this: it judges at the latest reading.
		expect(
			computeCrewPosition([{ key: 'a', readings: [reading] }], new Date(T0 + 10 * 60_000)),
		).toBeNull()
	})

	for (const speed of [0, null]) {
		it(`three people 600 m apart, one reading each every 7 minutes: the Moyen does not move (speed ${speed})`, () => {
			const phones = [0, 1, 2].map((index) => ({
				key: `p${index}`,
				sendsAt: every(420, index * 140, 2 * 3600),
				at: corner(index),
				speed,
			}))
			// From the moment the third one is known.
			const steps = play(phones, 280)
			expect(steps.every((step) => step.dispersed)).toBe(true)
			expect(steps.every((step) => step.places.length === 3)).toBe(true)
			expect(maxMoveMeters(steps)).toBeLessThan(0.01)
			expect(steps.every((step) => step.heading === null && step.speed === null)).toBe(true)
		})
	}

	it('the same every minute, with an accuracy between 5 and 50 m: the Moyen does not move', () => {
		const phones = [0, 1, 2].map((index) => ({
			key: `p${index}`,
			sendsAt: every(60, index * 20, 3600),
			at: corner(index),
			speed: 0,
			accuracy: (i: number) => 5 + ((i * 37 + index * 11) % 46),
		}))
		const steps = play(phones, 40)
		expect(steps.every((step) => step.dispersed)).toBe(true)
		expect(maxMoveMeters(steps)).toBeLessThan(0.01)
	})

	const CAR_SPEED = 25 // 90 km/h
	const car = () => (seconds: number) => ({ north: CAR_SPEED * seconds, east: 0 })

	it('a car at 90 km/h, readings every 20 s 7 s apart: never dispersed', () => {
		const phones = [0, 1, 2].map((index) => ({
			key: `p${index}`,
			sendsAt: every(20, index * 7, 1800),
			at: car(),
			speed: CAR_SPEED,
		}))
		const steps = play(phones)
		expect(steps.some((step) => step.dispersed)).toBe(false)
		for (const step of steps) {
			const truth = offset(CAR_SPEED * step.seconds, 0)
			expect(haversineDistanceMeters(step, truth)).toBeLessThan(50)
		}
	})

	it('a car at 90 km/h whose third phone goes silent stays within 50 m of the car, gathered', () => {
		const phones = [0, 1, 2].map((index) => ({
			key: `p${index}`,
			sendsAt: every(20, index * 7, index === 2 ? 300 : 1200),
			at: car(),
			speed: CAR_SPEED,
		}))
		const steps = play(phones)
		expect(steps.some((step) => step.dispersed)).toBe(false)
		for (const step of steps) {
			const truth = offset(CAR_SPEED * step.seconds, 0)
			expect(haversineDistanceMeters(step, truth)).toBeLessThan(50)
		}
		// Once muted, the silent phone follows the group: it no longer counts.
		const late = steps.filter((step) => step.seconds > 300 + 130)
		expect(late.every((step) => step.places.every((place) => place.key !== 'p2'))).toBe(true)
	})

	it('three people walking apart, one goes silent: it keeps its place, no jump, then leaves after 30 minutes', () => {
		const WALK = 1.4
		const SILENT_FROM = 900
		const phones = [0, 1, 2].map((index) => {
			const angle = (index * 2 * Math.PI) / 3
			const walkUntil = index === 2 ? SILENT_FROM : 4000
			return {
				key: `p${index}`,
				sendsAt: every(10, index * 3, index === 2 ? SILENT_FROM - 4 : 3600),
				at: (seconds: number) => {
					const distance = WALK * Math.min(seconds, walkUntil)
					return { north: distance * Math.cos(angle), east: distance * Math.sin(angle) }
				},
				speed: WALK,
			}
		})
		const steps = play(phones)
		const lastSilentReading = SILENT_FROM - 4 + 0
		const muted = steps.filter(
			(step) =>
				step.seconds > lastSilentReading + 120 &&
				step.seconds <= lastSilentReading + CREW_MUTED_PLACE_MAX_MS / 1000,
		)
		expect(muted.length).toBeGreaterThan(0)
		expect(muted.every((step) => step.dispersed)).toBe(true)
		expect(
			muted.every((step) => step.places.some((place) => place.key === 'p2' && place.muted)),
		).toBe(true)

		// No jump from the last readings before the silence to the end of the 30 minutes:
		// the centre moves at most by what the two walkers cover between two readings.
		const around = steps.filter(
			(step) =>
				step.seconds > SILENT_FROM - 300 &&
				step.seconds <= lastSilentReading + CREW_MUTED_PLACE_MAX_MS / 1000,
		)
		expect(maxMoveMeters(around)).toBeLessThan(15)

		const gone = steps.filter(
			(step) => step.seconds > lastSilentReading + CREW_MUTED_PLACE_MAX_MS / 1000,
		)
		expect(gone.length).toBeGreaterThan(0)
		expect(gone.every((step) => step.places.every((place) => place.key !== 'p2'))).toBe(true)
	})

	it('a batch sent after a gap gives a trail with no zigzag between two phones of the same car', () => {
		// p0 sends live; p1 lost the network for 10 minutes and sends its lot at the end.
		const phones = [0, 1].map((index) => ({
			key: `p${index}`,
			sendsAt: every(5, index * 2, 900),
			at: car(),
			speed: CAR_SPEED,
		}))
		const contributors = phones.map((phone) => ({ key: phone.key, readings: readingsOf(phone) }))
		const lot = contributors[1].readings.filter((r) => r.capturedAt.getTime() >= T0 + 300_000)
		for (const reading of lot) {
			const point = computeCrewPosition(contributors, reading.capturedAt)
			const truth = offset(CAR_SPEED * ((reading.capturedAt.getTime() - T0) / 1000), 0)
			expect(point?.dispersed).toBe(false)
			expect(haversineDistanceMeters(point as { lat: number; lon: number }, truth)).toBeLessThan(50)
		}
	})

	it('dispersed: no heading and no speed', () => {
		const a = { ...offset(0, 0), accuracy: 5, heading: 10, speed: 1, capturedAt: new Date(T0) }
		const b = { ...offset(800, 0), accuracy: 5, heading: 20, speed: 1, capturedAt: new Date(T0) }
		const result = computeCrewPosition(
			[
				{ key: 'a', readings: [a] },
				{ key: 'b', readings: [b] },
			],
			new Date(T0),
		)
		expect(result).toMatchObject({ dispersed: true, heading: null, speed: null })
		expect(result?.lat).toBeCloseTo((a.lat + b.lat) / 2, 10)
	})

	it('gathered: heading and speed from the most recent reading', () => {
		const a = { ...offset(0, 0), accuracy: 5, heading: 10, speed: 1, capturedAt: new Date(T0) }
		const b = {
			...offset(5, 0),
			accuracy: 5,
			heading: 20,
			speed: 2,
			capturedAt: new Date(T0 + 3000),
		}
		const result = computeCrewPosition(
			[
				{ key: 'a', readings: [a] },
				{ key: 'b', readings: [b] },
			],
			b.capturedAt,
		)
		expect(result).toMatchObject({ dispersed: false, heading: 20, speed: 2 })
	})

	it('uses a known apartness verdict instead of recomputing it', () => {
		const silent = {
			...offset(0, 0),
			accuracy: 5,
			heading: null,
			speed: null,
			capturedAt: new Date(T0),
		}
		const live = { ...silent, capturedAt: new Date(T0 + 10 * 60_000) }
		const contributors = [
			{ key: 'a', readings: [silent] },
			{ key: 'b', readings: [live] },
		]
		expect(mutedCrewReadings(contributors, live.capturedAt)).toEqual([
			{ key: 'a', reading: silent },
		])
		// Same spot: recomputed, it follows the group.
		expect(computeCrewPosition(contributors, live.capturedAt)?.places).toHaveLength(1)
		// The server says it was apart at that reading.
		expect(
			computeCrewPosition(contributors, live.capturedAt, { apartAtLastReading: () => true })
				?.places,
		).toHaveLength(2)
	})
})

describe('areSeparated', () => {
	const base = { accuracy: 10, heading: null, speed: 0, capturedAt: new Date(T0) }
	it('counts the margin, both accuracies and the distance covered between the readings', () => {
		// 50 + 10 + 10 = 70 m at the same instant.
		expect(areSeparated({ ...base, ...offset(0, 0) }, { ...base, ...offset(69, 0) })).toBe(false)
		expect(areSeparated({ ...base, ...offset(0, 0) }, { ...base, ...offset(71, 0) })).toBe(true)
		// 10 s apart at 25 m/s: 320 m.
		const moving = { ...base, speed: 25 }
		expect(
			areSeparated(
				{ ...moving, ...offset(0, 0) },
				{ ...moving, ...offset(310, 0), capturedAt: new Date(T0 + 10_000) },
			),
		).toBe(false)
	})

	it('assumes 1.5 m/s for a reading with no speed', () => {
		const still = { ...base, speed: null }
		// 70 + 1.5 × 20 = 100 m.
		const later = { ...still, capturedAt: new Date(T0 + 20_000) }
		expect(areSeparated({ ...still, ...offset(0, 0) }, { ...later, ...offset(95, 0) })).toBe(false)
		expect(areSeparated({ ...still, ...offset(0, 0) }, { ...later, ...offset(105, 0) })).toBe(true)
	})
})
