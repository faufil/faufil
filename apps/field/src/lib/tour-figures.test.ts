import type { TourLeg } from '@faufil/domain'

import { buildTourFigures, stepDetailParts, totalsParts } from './tour-figures'
import type { TourItem, TourView } from './tour-view'

const item = (
	key: string,
	poiId: string,
	state: TourItem['state'],
	extra: Partial<TourItem> = {},
) =>
	({
		key,
		rank: 0,
		poiId,
		name: poiId,
		state,
		stopId: state === 'current' || state === 'reached' ? null : key,
		dispatchId: null,
		tag: null,
		distanceMeters: 500,
		...extra,
	}) satisfies TourItem

const view = (...items: TourItem[]): TourView => ({
	phase: items.some((i) => i.state === 'current') ? 'enRoute' : 'canAdvance',
	items: items.map((i, index) => ({ ...i, rank: index + 1 })),
	next: items.find((i) => i.state === 'next') ?? null,
})

const ok = (poiId: string, meters: number, minutes: number, ascent: number | null): TourLeg => ({
	poiId,
	status: 'ok',
	geometry: null,
	distanceMeters: meters,
	durationSeconds: minutes * 60,
	ascentMeters: ascent,
	steps: [],
})
const failed = (poiId: string, status: 'unreachable' | 'unavailable'): TourLeg => ({
	poiId,
	status,
	geometry: null,
	distanceMeters: null,
	durationSeconds: null,
	ascentMeters: null,
	steps: [],
})

const noTrip = { currentTrip: null, position: null }

describe('buildTourFigures — what is left to do', () => {
	it('adds every planned leg when no trip is in progress', () => {
		const { totals } = buildTourFigures({
			view: view(item('a', 'pa', 'next'), item('b', 'pb', 'planned')),
			legs: [ok('pa', 680, 23, 84), ok('pb', 2700, 99, 386)],
			...noTrip,
		})
		expect(totals).toEqual({
			points: 2,
			distanceMeters: 3380,
			durationSeconds: 122 * 60,
			ascentMeters: 470,
			atLeast: false,
		})
	})

	it('counts the trip in progress, without the climb it does not know', () => {
		const { totals, steps } = buildTourFigures({
			view: view(item('h', 'ph', 'current'), item('a', 'pa', 'planned')),
			legs: [ok('pa', 690, 13, 0)],
			currentTrip: { distanceMeters: 1300, durationSeconds: 48 * 60 },
			position: null,
		})
		expect(steps.get('h')).toEqual({
			kind: 'route',
			distanceMeters: 1300,
			durationSeconds: 48 * 60,
			ascentMeters: null,
		})
		expect(totals).toMatchObject({ points: 2, distanceMeters: 1990, durationSeconds: 61 * 60 })
		expect(totals.ascentMeters).toBeNull()
	})

	it('leaves the reached point out, down to the last one', () => {
		const { totals } = buildTourFigures({
			view: view(item('h', 'ph', 'reached'), item('a', 'pa', 'next')),
			legs: [ok('pa', 690, 13, 30)],
			...noTrip,
		})
		expect(totals).toMatchObject({ points: 1, distanceMeters: 690, ascentMeters: 30 })
	})

	it('counts a leg without a path as a straight line, and says « at least »', () => {
		const { totals, steps } = buildTourFigures({
			view: view(item('a', 'pa', 'next'), item('b', 'pb', 'planned', { distanceMeters: 550 })),
			legs: [ok('pa', 2400, 110, 460), failed('pb', 'unreachable')],
			...noTrip,
		})
		expect(steps.get('b')).toEqual({ kind: 'noPath', straightMeters: 550 })
		expect(totals).toMatchObject({
			distanceMeters: 2950,
			durationSeconds: 110 * 60,
			ascentMeters: null,
			atLeast: true,
		})
	})

	it('hides the totals while a leg is not computed', () => {
		for (const legs of [null, [ok('pa', 680, 23, 84), failed('pb', 'unavailable')]]) {
			const { totals, steps } = buildTourFigures({
				view: view(item('a', 'pa', 'next'), item('b', 'pb', 'planned', { distanceMeters: 800 })),
				legs,
				...noTrip,
			})
			expect(steps.get('b')).toEqual({ kind: 'straight', straightMeters: 800 })
			expect(totals).toEqual({
				points: 2,
				distanceMeters: null,
				durationSeconds: null,
				ascentMeters: null,
				atLeast: false,
			})
		}
	})

	it('hides the climb when one leg does not know its own', () => {
		const { totals } = buildTourFigures({
			view: view(item('a', 'pa', 'next'), item('b', 'pb', 'planned')),
			legs: [ok('pa', 680, 23, 84), ok('pb', 900, 20, null)],
			...noTrip,
		})
		expect(totals).toMatchObject({ distanceMeters: 1580, ascentMeters: null })
	})

	it('shrinks the first leg as the Moyen moves along it', () => {
		const geometry = {
			type: 'LineString' as const,
			coordinates: [
				[5, 45],
				[5, 45.02],
			] as [number, number][],
		}
		const { steps } = buildTourFigures({
			view: view(item('a', 'pa', 'next'), item('b', 'pb', 'planned')),
			legs: [{ ...ok('pa', 2000, 40, 100), geometry }, ok('pb', 900, 20, 0)],
			currentTrip: null,
			position: { lat: 45.01, lon: 5 },
		})
		const first = steps.get('a')
		expect(first?.kind === 'route' && first.distanceMeters).toBe(1000)
		expect(first?.kind === 'route' && first.durationSeconds).toBe(20 * 60)
	})

	it('does not shrink a first leg that starts at the POI in progress', () => {
		const geometry = {
			type: 'LineString' as const,
			coordinates: [
				[5, 45],
				[5, 45.02],
			] as [number, number][],
		}
		const { steps } = buildTourFigures({
			view: view(item('h', 'ph', 'current'), item('a', 'pa', 'planned')),
			legs: [{ ...ok('pa', 2000, 40, 100), geometry }],
			currentTrip: null,
			position: { lat: 45.01, lon: 5 },
		})
		expect(steps.get('a')).toMatchObject({ distanceMeters: 2000 })
	})
})

const t = (key: string, options?: Record<string, unknown>) =>
	options ? `${key}(${Object.values(options).join(',')})` : key

describe('labels', () => {
	it('reads a step by the paths, with its climb from 20 m', () => {
		const step = { kind: 'route' as const, distanceMeters: 680, durationSeconds: 23 * 60 }
		expect(stepDetailParts({ ...step, ascentMeters: 84 }, t, 'fr')).toEqual([
			'680 m',
			'common.duration.minutes(23)',
			'field.tour.climb(84)',
		])
		expect(stepDetailParts({ ...step, ascentMeters: 12 }, t, 'fr')).toHaveLength(2)
	})

	it('reads a step without a path, or not computed', () => {
		expect(stepDetailParts({ kind: 'noPath', straightMeters: 550 }, t, 'fr')).toEqual([
			'field.tour.noPath',
			'field.tour.straightLine(550 m)',
		])
		expect(stepDetailParts({ kind: 'straight', straightMeters: 1500 }, t, 'fr')).toEqual([
			'field.tour.straightLine(1,5 km)',
		])
		expect(stepDetailParts({ kind: 'straight', straightMeters: null }, t, 'fr')).toEqual([])
	})

	it('reads the totals, the climb only on request', () => {
		const totals = {
			points: 8,
			distanceMeters: 12100,
			durationSeconds: 6 * 3600 + 45 * 60,
			ascentMeters: 980,
			atLeast: false,
		}
		expect(totalsParts(totals, t, 'fr', { points: true })).toEqual([
			'field.tour.points(8)',
			'12,1 km',
			'common.duration.hoursMinutes(6,45)',
		])
		expect(totalsParts({ ...totals, atLeast: true }, t, 'fr', { climb: true })).toEqual([
			'field.tour.atLeast(12,1 km)',
			'common.duration.hoursMinutes(6,45)',
			'field.tour.climbTotal(980)',
		])
		// The climb is a number of the language: « 3 862 m de montée », « 3,862 m climb ».
		const high = { ...totals, ascentMeters: 3862 }
		expect(totalsParts(high, t, 'fr', { climb: true }).at(-1)).toBe(
			'field.tour.climbTotal(3\u202f862)',
		)
		expect(totalsParts(high, t, 'en', { climb: true }).at(-1)).toBe('field.tour.climbTotal(3,862)')
		expect(
			totalsParts({ ...totals, distanceMeters: null, durationSeconds: null }, t, 'fr', {
				points: true,
			}),
		).toEqual(['field.tour.points(8)'])
	})
})
