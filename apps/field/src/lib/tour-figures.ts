// The figures of a Tournée: each step by the paths (`tour.list`'s legs), and what is
// left to do, trip in progress included. Pure, so the rules on what is hidden live here.
import { type TourLeg, remainingRouteProgress } from '@faufil/domain'
import { formatTripDuration } from '@faufil/i18n'

import { formatDistanceMeters } from './geo'
import type { TourItem, TourView } from './tour-view'

export type StepFigures =
	// By the paths: ORS found a route.
	| { kind: 'route'; distanceMeters: number; durationSeconds: number; ascentMeters: number | null }
	// ORS found no path: « Aucun chemin · 550 m en ligne droite ».
	| { kind: 'noPath'; straightMeters: number | null }
	// Not computed yet, or a profile without road routing (boat, aircraft).
	| { kind: 'straight'; straightMeters: number | null }

export interface TourTotals {
	// Points left, the one in progress included.
	points: number
	// Null while a step is not computed: a total that leaves it out would be wrong.
	distanceMeters: number | null
	durationSeconds: number | null
	// Null in progress (the trip's own climb is unknown) or when one step does not know its own.
	ascentMeters: number | null
	// A step without a path counts as a straight line: the real distance is longer.
	atLeast: boolean
}

export interface TourFigures {
	// By `TourItem.key`; a reached point has none.
	steps: ReadonlyMap<string, StepFigures>
	totals: TourTotals
}

interface Args {
	view: TourView
	legs: readonly TourLeg[] | null
	// What is left of the trip in progress, from its route (`poiAssignment.listRoutes`).
	currentTrip: { distanceMeters: number; durationSeconds: number } | null
	position: { lat: number; lon: number } | null
}

// A head toward a POI is where the first leg starts; otherwise it starts at the Moyen, possibly
// from an older position, so it shrinks with the position like the trip in progress does.
function firstLegMoves(items: readonly TourItem[]): boolean {
	return !items.some((item) => item.stopId === null && item.poiId !== null)
}

function legFigures(leg: TourLeg | undefined, item: TourItem, shrink: Args['position']) {
	const straightMeters = item.distanceMeters
	if (leg?.status === 'unreachable') return { kind: 'noPath', straightMeters } as const
	if (leg?.status !== 'ok' || leg.durationSeconds === null || leg.distanceMeters === null) {
		return { kind: 'straight', straightMeters } as const
	}
	const progress = shrink ? remainingRouteProgress(leg, shrink) : null
	return {
		kind: 'route',
		distanceMeters: progress?.distanceMeters ?? leg.distanceMeters,
		durationSeconds: progress?.durationSeconds ?? leg.durationSeconds,
		ascentMeters: leg.ascentMeters,
	} as const
}

export function buildTourFigures({ view, legs, currentTrip, position }: Args): TourFigures {
	const legByPoi = new Map((legs ?? []).map((leg) => [leg.poiId, leg] as const))
	const steps = new Map<string, StepFigures>()
	const moves = firstLegMoves(view.items)
	let firstPlanned = true
	for (const item of view.items) {
		if (item.state === 'reached') continue
		if (item.stopId === null) {
			steps.set(
				item.key,
				currentTrip
					? { kind: 'route', ...currentTrip, ascentMeters: null }
					: { kind: 'straight', straightMeters: item.distanceMeters },
			)
			continue
		}
		const leg = item.poiId ? legByPoi.get(item.poiId) : undefined
		steps.set(item.key, legFigures(leg, item, firstPlanned && moves ? position : null))
		firstPlanned = false
	}
	return { steps, totals: sumSteps(steps, view.phase === 'enRoute') }
}

function sumSteps(steps: ReadonlyMap<string, StepFigures>, enRoute: boolean): TourTotals {
	let distance = 0
	let duration = 0
	let ascent = 0
	let known = true
	let ascentKnown = !enRoute
	let atLeast = false
	for (const step of steps.values()) {
		if (step.kind === 'route') {
			distance += step.distanceMeters
			duration += step.durationSeconds
			if (step.ascentMeters === null) ascentKnown = false
			else ascent += step.ascentMeters
			continue
		}
		ascentKnown = false
		if (step.kind === 'straight' || step.straightMeters === null) known = false
		else {
			atLeast = true
			distance += step.straightMeters
		}
	}
	return {
		points: steps.size,
		distanceMeters: known ? distance : null,
		durationSeconds: known ? duration : null,
		ascentMeters: known && ascentKnown ? ascent : null,
		atLeast: known && atLeast,
	}
}

// A step's climb is shown from this much: below it, it is noise on a walk.
const CLIMB_SHOWN_FROM_METERS = 20

type Translate = (key: string, options?: Record<string, unknown>) => string

// « 680 m », « 23 min », « +84 m »; joined with « · » on screen and « , » for a screen reader.
export function stepDetailParts(step: StepFigures, t: Translate, language: string): string[] {
	if (step.kind === 'route') {
		const parts = [
			formatDistanceMeters(step.distanceMeters, language),
			formatTripDuration(t, step.durationSeconds),
		]
		const ascent = step.ascentMeters === null ? 0 : Math.round(step.ascentMeters)
		const meters = ascent.toLocaleString(language) // « 1 250 », « 1,250 »
		if (ascent >= CLIMB_SHOWN_FROM_METERS) parts.push(t('field.tour.climb', { meters }))
		return parts
	}
	const straight =
		step.straightMeters === null
			? null
			: t('field.tour.straightLine', {
					distance: formatDistanceMeters(step.straightMeters, language),
				})
	const parts = step.kind === 'noPath' ? [t('field.tour.noPath'), straight] : [straight]
	return parts.filter((part): part is string => part !== null)
}

// « 8 points · 12,1 km · 6 h 45 » on the strip, « 12,1 km · 6 h 45 · 980 m de montée » in the sheet.
export function totalsParts(
	totals: TourTotals,
	t: Translate,
	language: string,
	show: { points?: boolean; climb?: boolean },
): string[] {
	const parts: string[] = []
	if (show.points) parts.push(t('field.tour.points', { count: totals.points }))
	if (totals.distanceMeters !== null) {
		const distance = formatDistanceMeters(totals.distanceMeters, language)
		parts.push(totals.atLeast ? t('field.tour.atLeast', { distance }) : distance)
	}
	if (totals.durationSeconds !== null) parts.push(formatTripDuration(t, totals.durationSeconds))
	const ascent = totals.ascentMeters === null ? 0 : Math.round(totals.ascentMeters)
	if (show.climb && ascent >= CLIMB_SHOWN_FROM_METERS) {
		parts.push(t('field.tour.climbTotal', { meters: ascent.toLocaleString(language) }))
	}
	return parts
}
