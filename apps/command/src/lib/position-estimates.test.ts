import {
	type RouteGeometry,
	destinationPoint,
	haversineDistanceMeters,
	isPointInPolygon,
	positionEstimateMinutesByProfile,
} from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	type EstimateAssetInput,
	buildPositionEstimateDrawing,
	isZoneShown,
	needsReachableArea,
	selectEstimateCandidates,
} from './position-estimates'

const NOW = new Date('2026-12-23T12:00:00Z')
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000)
const START = { lat: 44.7, lon: 5.4 }
const END = destinationPoint(START, 90, 10_000)
const ROUTE: RouteGeometry = {
	type: 'LineString',
	coordinates: [
		[START.lon, START.lat],
		[END.lon, END.lat],
	],
}

const asset = (overrides: Partial<EstimateAssetInput> = {}): EstimateAssetInput => ({
	assetId: 'a1',
	profile: 'vehicle',
	statusCode: 'available',
	position: { ...START, heading: 90, speed: 10, lastCapturedAt: minutesAgo(5) },
	...overrides,
})

const dispatch = { id: 'd1', assetId: 'a1', poiId: 'p1', targetAssetId: null, arrivedAt: null }
const okRoute = {
	poiAssignmentId: 'd1',
	status: 'ok',
	geometry: ROUTE,
	distanceMeters: 10_000,
	durationSeconds: 1000,
}

describe('selectEstimateCandidates', () => {
	it('keeps a Moyen whose position is no longer fresh, with its route', () => {
		const [candidate] = selectEstimateCandidates([asset()], [dispatch], [okRoute], NOW)
		expect(candidate?.assetId).toBe('a1')
		expect(candidate?.route?.geometry).toBe(ROUTE)
	})

	it('estimates nothing in Pause, Hors service, with a fresh or too old position', () => {
		const excluded = [
			asset({ statusCode: 'unavailable' }),
			asset({ statusCode: 'out_of_service' }),
			asset({ position: { ...START, heading: 90, speed: 10, lastCapturedAt: minutesAgo(1) } }),
			asset({ position: { ...START, heading: 90, speed: 10, lastCapturedAt: minutesAgo(61) } }),
			asset({ position: undefined }),
		]
		expect(selectEstimateCandidates(excluded, [], [], NOW)).toEqual([])
	})

	it("stops at the owning Organisation's duration", () => {
		const walker = (minutes: number) =>
			asset({
				profile: 'pedestrian',
				position: { ...START, heading: 90, speed: 1, lastCapturedAt: minutesAgo(minutes) },
			})
		const max = positionEstimateMinutesByProfile({ vehicleMinutes: 60, pedestrianMinutes: 30 })
		expect(selectEstimateCandidates([walker(30)], [], [], NOW, max)).toHaveLength(1)
		expect(selectEstimateCandidates([walker(31)], [], [], NOW, max)).toEqual([])
	})

	it('ignores a route that is not ok, or a Dépêche already arrived', () => {
		const notOk = selectEstimateCandidates(
			[asset()],
			[dispatch],
			[{ ...okRoute, status: 'computing' }],
			NOW,
		)
		expect(notOk[0]?.route).toBeNull()
		const arrived = selectEstimateCandidates(
			[asset()],
			[{ ...dispatch, arrivedAt: minutesAgo(3) }],
			[okRoute],
			NOW,
		)
		expect(arrived[0]?.route).toBeNull()
	})

	it('reads a capture date sent as a string by the realtime events', () => {
		const position = {
			...START,
			heading: 90,
			speed: 10,
			lastCapturedAt: minutesAgo(5).toISOString(),
		}
		expect(selectEstimateCandidates([asset({ position })], [], [], NOW)).toHaveLength(1)
	})
})

describe('isZoneShown and needsReachableArea', () => {
	const [withRoute] = selectEstimateCandidates([asset()], [dispatch], [okRoute], NOW)
	const [withoutRoute] = selectEstimateCandidates([asset()], [], [], NOW)
	const idle = { hovered: false, selected: false, alarmed: false }

	it('shows the zone of a Moyen without route on hover and selection only', () => {
		if (!withoutRoute) throw new Error('no candidate')
		expect(isZoneShown(withoutRoute, idle)).toBe(false)
		expect(isZoneShown(withoutRoute, { ...idle, hovered: true })).toBe(true)
		expect(isZoneShown(withoutRoute, { ...idle, selected: true })).toBe(true)
	})

	it('shows the zone of a Moyen on its route only in Alerte', () => {
		if (!withRoute) throw new Error('no candidate')
		expect(isZoneShown(withRoute, { ...idle, hovered: true, selected: true })).toBe(false)
		expect(isZoneShown(withRoute, { ...idle, alarmed: true })).toBe(true)
		expect(needsReachableArea(withRoute, false)).toBe(false)
		expect(needsReachableArea(withRoute, true)).toBe(true)
	})
})

describe('buildPositionEstimateDrawing', () => {
	const base = {
		averageSpeedByAsset: new Map<string, number | null>(),
		colorByAsset: new Map([['a1', '#16a34a']]),
		fadedAssetIds: new Set<string>(),
		now: NOW,
	}

	it('moves the point along the route with no dotted line and no zone', () => {
		const candidates = selectEstimateCandidates([asset()], [dispatch], [okRoute], NOW)
		const drawing = buildPositionEstimateDrawing({
			...base,
			candidates,
			areaByAsset: new Map(),
			shownZoneAssetIds: new Set(),
		})
		expect(drawing.ghosts).toHaveLength(1)
		expect(drawing.ghosts[0]?.onRoute).toBe(true)
		expect(drawing.lines.features).toEqual([])
		expect(drawing.zones.features).toEqual([])
	})

	it('without route, ties the point to the last position and draws the shown zone', () => {
		const candidates = selectEstimateCandidates([asset()], [], [], NOW)
		const drawing = buildPositionEstimateDrawing({
			...base,
			candidates,
			areaByAsset: new Map([['a1', { status: 'circle' as const, radiusMeters: 3000 }]]),
			shownZoneAssetIds: new Set(['a1']),
		})
		const [ghost] = drawing.ghosts
		const [zone] = drawing.zones.features
		expect(ghost?.onRoute).toBe(false)
		expect(drawing.lines.features).toHaveLength(1)
		expect(zone?.properties).toEqual({ assetId: 'a1', color: '#16a34a', faded: false })
		if (!ghost || zone?.geometry.type !== 'Polygon') throw new Error('missing drawing')
		expect(isPointInPolygon(ghost, zone.geometry as never)).toBe(true)
	})

	it('keeps the zone hidden when it is not shown, even once loaded', () => {
		const candidates = selectEstimateCandidates([asset()], [], [], NOW)
		const drawing = buildPositionEstimateDrawing({
			...base,
			candidates,
			areaByAsset: new Map([['a1', { status: 'circle' as const, radiusMeters: 3000 }]]),
			shownZoneAssetIds: new Set(),
		})
		expect(drawing.zones.features).toEqual([])
		expect(drawing.ghosts).toHaveLength(1)
	})

	it('draws the circle at the current age, so the point keeps moving between two requests', () => {
		const candidates = selectEstimateCandidates([asset()], [], [], NOW)
		// Asked one minute ago: 10 m/s × 4 min.
		const drawing = buildPositionEstimateDrawing({
			...base,
			candidates,
			areaByAsset: new Map([['a1', { status: 'circle' as const, radiusMeters: 2400 }]]),
			shownZoneAssetIds: new Set(),
		})
		const [ghost] = drawing.ghosts
		if (!ghost) throw new Error('no ghost')
		// 10 m/s × 5 min, not stuck on the 2.4 km circle.
		expect(haversineDistanceMeters(START, ghost)).toBeGreaterThan(2900)
	})

	it('has no point fantôme once the Dépêche is on site, and fades what it is told to', () => {
		const candidates = selectEstimateCandidates(
			[asset()],
			[{ ...dispatch, arrivedAt: minutesAgo(3) }],
			[okRoute],
			NOW,
		)
		const drawing = buildPositionEstimateDrawing({
			...base,
			candidates,
			areaByAsset: new Map([['a1', { status: 'circle' as const, radiusMeters: 3000 }]]),
			shownZoneAssetIds: new Set(['a1']),
			fadedAssetIds: new Set(['a1']),
		})
		expect(drawing.ghosts).toEqual([])
		expect(drawing.zones.features[0]?.properties?.faded).toBe(true)
	})
})
