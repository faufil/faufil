import {
	MAP_MEASURE_MAX_POINTS,
	type MapMeasureMode,
	type MapMeasureRouteResult,
	haversineDistanceMeters,
} from '@faufil/domain'

// The Distance tab of « Mesurer », without React: which points, where they
// are now, and what each leg measures. Nothing here is stored anywhere.

export type MeasureMode = 'crow' | MapMeasureMode

// A point is a place on the map, or a Moyen or a POI it snapped to: a snapped Moyen that
// moves takes its point with it.
export type MeasurePoint =
	| { kind: 'map'; lat: number; lon: number }
	| { kind: 'asset'; id: string }
	| { kind: 'poi'; id: string }

export type PlacedPoint = { point: MeasurePoint; lat: number; lon: number; name: string | null }

type Place = { lat: number; lon: number; name: string }
export type MeasureLookup = {
	asset: (id: string) => Place | undefined
	poi: (id: string) => Place | undefined
}

function pointKey(point: MeasurePoint): string {
	return point.kind === 'map' ? `${point.lat},${point.lon}` : `${point.kind}:${point.id}`
}

export function addPoint(points: MeasurePoint[], next: MeasurePoint): MeasurePoint[] {
	if (points.length >= MAP_MEASURE_MAX_POINTS) return points
	const last = points.at(-1)
	// Clicking the same place twice in a row adds no empty leg.
	return last && pointKey(last) === pointKey(next) ? points : [...points, next]
}

// A Moyen without a position, or a POI deleted since, drops out of the measure.
export function placePoints(points: MeasurePoint[], lookup: MeasureLookup): PlacedPoint[] {
	return points.flatMap((point): PlacedPoint[] => {
		if (point.kind === 'map') return [{ point, lat: point.lat, lon: point.lon, name: null }]
		const place = point.kind === 'asset' ? lookup.asset(point.id) : lookup.poi(point.id)
		return place ? [{ point, ...place }] : []
	})
}

// Which points the route answer belongs to: a moving Moyen keeps its identity.
export function measureIdentity(mode: MeasureMode, placed: PlacedPoint[]): string {
	return `${mode}|${placed.map(({ point }) => pointKey(point)).join(';')}`
}

// When to ask the server again: a Moyen counts as moved past about 100 m.
export function measureRouteKey(identity: string, placed: PlacedPoint[]): string {
	const where = placed.map(({ lat, lon }) => `${lat.toFixed(3)},${lon.toFixed(3)}`)
	return `${identity}|${where.join(';')}`
}

// `straight`: as the crow flies. `pending`: waiting for the server. `noPath`: no way
// between the two points. `unavailable`: no route service right now.
export type LegState = 'straight' | 'routed' | 'pending' | 'noPath' | 'unavailable'
export type MeasureLeg = {
	coordinates: [number, number][]
	distanceMeters: number | null
	durationSeconds: number | null
	state: LegState
}

export type MeasureSummary = {
	legs: MeasureLeg[]
	totalMeters: number | null
	totalSeconds: number | null
	// A leg without a path counts as the crow flies: the real total is longer.
	atLeast: boolean
	unavailable: boolean
}

function straight(from: PlacedPoint, to: PlacedPoint, state: LegState): MeasureLeg {
	const crow = state === 'straight' || state === 'noPath'
	return {
		coordinates: [
			[from.lon, from.lat],
			[to.lon, to.lat],
		],
		distanceMeters: crow ? haversineDistanceMeters(from, to) : null,
		durationSeconds: null,
		state,
	}
}

function sum(values: (number | null)[]): number | null {
	return values.some((value) => value == null)
		? null
		: values.reduce<number>((total, value) => total + (value ?? 0), 0)
}

// `route`: the server's answer for these very points, `null` while it is awaited.
export function measureSummary(
	mode: MeasureMode,
	placed: PlacedPoint[],
	route: MapMeasureRouteResult | null,
): MeasureSummary {
	const pairs = placed.slice(1).map((to, index) => [placed[index], to] as const)
	const legs = pairs.map(([from, to], index): MeasureLeg => {
		if (mode === 'crow') return straight(from, to, 'straight')
		if (!route) return straight(from, to, 'pending')
		if (route.status === 'unavailable') return straight(from, to, 'unavailable')
		const leg = route.status === 'ok' ? route.legs[index] : undefined
		if (!leg || leg.distanceMeters == null) return straight(from, to, 'noPath')
		const { geometry, distanceMeters, durationSeconds } = leg
		return { coordinates: geometry.coordinates, distanceMeters, durationSeconds, state: 'routed' }
	})
	const atLeast = legs.some((leg) => leg.state === 'noPath')
	const roadTime = mode !== 'crow' && !atLeast
	return {
		legs,
		totalMeters: legs.length > 0 ? sum(legs.map((leg) => leg.distanceMeters)) : null,
		totalSeconds: roadTime && legs.length > 0 ? sum(legs.map((leg) => leg.durationSeconds)) : null,
		atLeast,
		unavailable: route?.status === 'unavailable' && mode !== 'crow',
	}
}
