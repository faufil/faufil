import { describe, expect, it } from 'vitest'

import type { DispatchProgress } from './dispatch-progress'
import { isLowBattery, lastSeenTone, secondaryLineParts, soloChip } from './moyen-secondary-line'

const MIN = 60_000
const NOW = Date.parse('2026-12-20T12:00:00Z')
const ago = (minutes: number) => new Date(NOW - minutes * MIN)

const destination: DispatchProgress = {
	poiName: 'Point d’écoute 1',
	kind: 'poi',
	distanceMeters: 1200,
	durationSeconds: 480,
	approximate: false,
	arrivedAt: ago(12),
}

describe('lastSeenTone', () => {
	it.each([
		[1, 'muted'],
		[9, 'muted'],
		[10, 'warning'],
		[59, 'warning'],
		[60, 'danger'],
		[120, 'danger'],
	] as const)('%i min on an active Moyen is %s', (minutes, tone) => {
		expect(lastSeenTone(minutes * MIN, 'active')).toBe(tone)
	})

	it('stays grey for an Indisponible or Hors service Moyen at any age', () => {
		for (const code of ['unavailable', 'out_of_service'] as const) {
			expect(lastSeenTone(120 * MIN, code)).toBe('muted')
		}
	})
})

describe('isLowBattery', () => {
	it('is amber strictly below 25 %, never for an unknown level', () => {
		expect(isLowBattery(24)).toBe(true)
		expect(isLowBattery(25)).toBe(false)
		expect(isLowBattery(null)).toBe(false)
	})
})

describe('secondaryLineParts', () => {
	const base = { lowestBattery: null, now: NOW }

	it('En route: destination with route distance and ETA', () => {
		expect(
			secondaryLineParts({ ...base, statusCode: 'en_route', destination, lastCapturedAt: ago(0) }),
		).toEqual([
			{
				kind: 'destination',
				name: 'Point d’écoute 1',
				distanceMeters: 1200,
				durationSeconds: 480,
				approximate: false,
			},
		])
	})

	it('En route without a route keeps the straight-line distance flagged approximate', () => {
		const [part] = secondaryLineParts({
			...base,
			statusCode: 'en_route',
			destination: { ...destination, durationSeconds: null, approximate: true },
			lastCapturedAt: ago(0),
		})
		expect(part).toMatchObject({ kind: 'destination', approximate: true, durationSeconds: null })
	})

	it('En route with a position older than 10 minutes drops distance and ETA, keeps the destination and adds « Vu il y a »', () => {
		expect(
			secondaryLineParts({ ...base, statusCode: 'en_route', destination, lastCapturedAt: ago(14) }),
		).toEqual([
			{
				kind: 'destination',
				name: 'Point d’écoute 1',
				distanceMeters: null,
				durationSeconds: null,
				approximate: false,
			},
			{ kind: 'lastSeen', tone: 'warning', since: ago(14) },
		])
	})

	it('Active on a POI shows the place and the time on site', () => {
		expect(
			secondaryLineParts({ ...base, statusCode: 'active', destination, lastCapturedAt: ago(0) }),
		).toEqual([{ kind: 'onSite', name: 'Point d’écoute 1', since: ago(12) }])
	})

	it('Active without a destination shows nothing after the badge', () => {
		expect(
			secondaryLineParts({
				...base,
				statusCode: 'active',
				destination: null,
				lastCapturedAt: ago(0),
			}),
		).toEqual([])
	})

	it('Disponible shows the lowest battery; nothing without one', () => {
		expect(
			secondaryLineParts({
				...base,
				statusCode: 'available',
				destination: null,
				lowestBattery: 18,
				lastCapturedAt: ago(0),
			}),
		).toEqual([{ kind: 'battery', lowestBattery: 18 }])
		expect(
			secondaryLineParts({
				...base,
				statusCode: 'available',
				destination: null,
				lastCapturedAt: ago(0),
			}),
		).toEqual([])
	})

	it('Disponible with a position older than 10 minutes swaps the battery for « Vu il y a »', () => {
		expect(
			secondaryLineParts({
				...base,
				statusCode: 'available',
				destination: null,
				lowestBattery: 80,
				lastCapturedAt: ago(30),
			}),
		).toEqual([{ kind: 'lastSeen', tone: 'warning', since: ago(30) }])
	})

	it('Indisponible and Hors service always show « Vu il y a », grey', () => {
		for (const statusCode of ['unavailable', 'out_of_service'] as const) {
			expect(
				secondaryLineParts({ ...base, statusCode, destination: null, lastCapturedAt: ago(200) }),
			).toEqual([{ kind: 'lastSeen', tone: 'muted', since: ago(200) }])
		}
	})

	it('shows « Vu il y a » as soon as the position leaves the fresh tier, grey until 10 minutes', () => {
		expect(
			secondaryLineParts({
				...base,
				statusCode: 'active',
				destination: null,
				lastCapturedAt: ago(3),
			}),
		).toEqual([{ kind: 'lastSeen', tone: 'muted', since: ago(3) }])
		expect(
			secondaryLineParts({
				...base,
				statusCode: 'active',
				destination: null,
				lastCapturedAt: ago(1),
			}),
		).toEqual([])
	})
})

describe('soloChip', () => {
	const due = new Date(NOW + 12 * MIN).toISOString()

	it('is neutral while the Check-in is not due', () => {
		expect(soloChip({ nextCheckInDueAt: due, noNetworkUntil: null }, false, NOW)).toEqual({
			state: 'ok',
			tone: 'muted',
			remainingMs: 12 * MIN,
		})
	})

	it('turns amber in the grace delay and red once the Alerte is open', () => {
		const late = new Date(NOW - 3 * MIN).toISOString()
		expect(soloChip({ nextCheckInDueAt: late, noNetworkUntil: null }, false, NOW)).toMatchObject({
			state: 'grace',
			tone: 'warning',
			overdueMs: 3 * MIN,
		})
		expect(soloChip({ nextCheckInDueAt: late, noNetworkUntil: null }, true, NOW)).toMatchObject({
			state: 'missed',
			tone: 'danger',
		})
	})

	it('goes back to the Check-in deadline once the announced gap is over', () => {
		const over = new Date(NOW - 1 * MIN).toISOString()
		expect(soloChip({ nextCheckInDueAt: due, noNetworkUntil: over }, false, NOW).state).toBe('ok')
	})

	it('is neutral during an announced gap in coverage, even past the deadline', () => {
		const until = new Date(NOW + 30 * MIN).toISOString()
		const late = new Date(NOW - 3 * MIN).toISOString()
		expect(soloChip({ nextCheckInDueAt: late, noNetworkUntil: until }, false, NOW)).toMatchObject({
			state: 'noNetwork',
			tone: 'muted',
		})
	})
})
