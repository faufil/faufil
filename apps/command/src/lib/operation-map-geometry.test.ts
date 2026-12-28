import type { RouteGeometry, ZoneGeometry } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import {
	type ActivePoiAssignmentInput,
	type PoiAssignmentRouteInput,
	type ZoneInput,
	type ZoneTypeStyleInput,
	buildActiveZonesGeoJSON,
	buildRouteLinesGeoJSON,
} from './operation-map-geometry'

const SQUARE_GEOMETRY: ZoneGeometry = {
	type: 'Polygon',
	coordinates: [
		[
			[0, 0],
			[0, 1],
			[1, 1],
			[1, 0],
			[0, 0],
		],
	],
}

describe('buildActiveZonesGeoJSON', () => {
	const zoneType: ZoneTypeStyleInput = {
		strokeColor: '#ff0000',
		strokeWidth: 3,
		strokeStyle: 'dashed',
		fillColor: '#ffcccc',
	}

	it('returns an empty FeatureCollection for an empty Zone list', () => {
		const result = buildActiveZonesGeoJSON([], new Map(), null)
		expect(result).toEqual({ type: 'FeatureCollection', features: [] })
	})

	it('includes an `actif` Zone, carrying its Zone Type styling', () => {
		const zones: ZoneInput[] = [
			{ id: 'z1', name: 'Zone 1', status: 'actif', zoneTypeId: 't1', geometry: SQUARE_GEOMETRY },
		]
		const result = buildActiveZonesGeoJSON(zones, new Map([['t1', zoneType]]), null)

		expect(result.features).toHaveLength(1)
		expect(result.features[0]).toEqual({
			type: 'Feature',
			id: 'z1',
			geometry: SQUARE_GEOMETRY,
			properties: {
				zoneId: 'z1',
				name: 'Zone 1',
				strokeColor: '#ff0000',
				strokeWidth: 3,
				strokeStyle: 'dashed',
				fillColor: '#ffcccc',
			},
		})
	})

	it('excludes a `levé` (raised) Zone', () => {
		const zones: ZoneInput[] = [
			{ id: 'z1', name: 'Zone 1', status: 'levé', zoneTypeId: 't1', geometry: SQUARE_GEOMETRY },
		]
		expect(buildActiveZonesGeoJSON(zones, new Map([['t1', zoneType]]), null).features).toEqual([])
	})

	it('excludes the Zone currently being edited even if it is `actif`', () => {
		const zones: ZoneInput[] = [
			{ id: 'z1', name: 'Zone 1', status: 'actif', zoneTypeId: 't1', geometry: SQUARE_GEOMETRY },
			{ id: 'z2', name: 'Zone 2', status: 'actif', zoneTypeId: 't1', geometry: SQUARE_GEOMETRY },
		]
		const result = buildActiveZonesGeoJSON(zones, new Map([['t1', zoneType]]), 'z1')
		expect(result.features.map((f) => f.id)).toEqual(['z2'])
	})

	it('falls back to default styling when the Zone Type lookup misses', () => {
		const zones: ZoneInput[] = [
			{
				id: 'z1',
				name: 'Zone 1',
				status: 'actif',
				zoneTypeId: 'missing',
				geometry: SQUARE_GEOMETRY,
			},
		]
		const result = buildActiveZonesGeoJSON(zones, new Map(), null)
		expect(result.features[0]?.properties).toEqual({
			zoneId: 'z1',
			name: 'Zone 1',
			strokeColor: '#000000',
			strokeWidth: 2,
			strokeStyle: 'solid',
			fillColor: 'transparent',
		})
	})
})

describe('buildRouteLinesGeoJSON', () => {
	const LINE_GEOMETRY: RouteGeometry = {
		type: 'LineString',
		coordinates: [
			[0, 0],
			[1, 1],
		],
	}

	const baseRoute: PoiAssignmentRouteInput = {
		poiAssignmentId: 'pa1',
		status: 'ok',
		geometry: LINE_GEOMETRY,
		durationSeconds: 120,
		distanceMeters: 500,
	}

	const baseAssignment: ActivePoiAssignmentInput = {
		id: 'pa1',
		assetId: 'a1',
		poiId: 'poi1',
		targetAssetId: null,
		arrivedAt: null,
	}

	function build(overrides: Partial<RouteLinesGeoJSONArgs> = {}) {
		return buildRouteLinesGeoJSON({
			routes: [baseRoute],
			activeAssignmentById: new Map([['pa1', baseAssignment]]),
			assetById: new Map([['a1', { statusId: 's1' }]]),
			statusById: new Map([['s1', { color: '#123456' }]]),
			selectedAssetIds: new Set(),
			hoveredAssetId: null,
			positions: {},
			...overrides,
		})
	}
	type RouteLinesGeoJSONArgs = Parameters<typeof buildRouteLinesGeoJSON>[0]

	it('returns an empty FeatureCollection when there are no routes', () => {
		const result = buildRouteLinesGeoJSON({
			routes: [],
			activeAssignmentById: new Map(),
			assetById: new Map(),
			statusById: new Map(),
			selectedAssetIds: new Set(),
			hoveredAssetId: null,
			positions: {},
		})
		expect(result).toEqual({ type: 'FeatureCollection', features: [] })
	})

	it('draws a `status: ok` route with its Asset Status color', () => {
		const result = build()
		expect(result.features).toHaveLength(1)
		expect(result.features[0]?.properties.color).toBe('#123456')
		expect(result.features[0]?.properties.durationSeconds).toBe(120)
		expect(result.features[0]?.properties.distanceMeters).toBe(500)
	})

	it('excludes a route whose status is not `ok` (e.g. `computing`)', () => {
		const result = build({ routes: [{ ...baseRoute, status: 'computing', geometry: null }] })
		expect(result.features).toEqual([])
	})

	it('excludes a route with a null geometry', () => {
		const result = build({ routes: [{ ...baseRoute, geometry: null }] })
		expect(result.features).toEqual([])
	})

	it('excludes a route whose Assignment has already arrived', () => {
		const result = build({
			activeAssignmentById: new Map([
				['pa1', { ...baseAssignment, arrivedAt: '2026-01-01T00:00:00Z' }],
			]),
		})
		expect(result.features).toEqual([])
	})

	it("marks a selected Asset's route as focused, full opacity and width", () => {
		const result = build({ selectedAssetIds: new Set(['a1']) })
		expect(result.features[0]?.properties).toMatchObject({
			isFocused: true,
			isAttenuated: false,
			opacity: 1,
			width: 3.5,
		})
	})

	it("marks a hovered Asset's route as focused", () => {
		const result = build({ hoveredAssetId: 'a1' })
		expect(result.features[0]?.properties.isFocused).toBe(true)
	})

	it('attenuates a route when another Asset is focused', () => {
		const result = build({ selectedAssetIds: new Set(['other']) })
		expect(result.features[0]?.properties).toMatchObject({
			isFocused: false,
			isAttenuated: true,
			opacity: 0.4,
		})
	})

	it('defaults to the 50% DefaultView tier when nothing is focused', () => {
		const result = build()
		expect(result.features[0]?.properties).toMatchObject({
			isFocused: false,
			isAttenuated: false,
			opacity: 0.5,
			width: 2,
		})
	})

	it('falls back to the default blue when the Asset/Status lookup misses', () => {
		const result = build({ assetById: new Map(), statusById: new Map() })
		expect(result.features[0]?.properties.color).toBe('#2563eb')
	})

	it('masks the travelled portion of the route against the dispatched Asset position', () => {
		// The dispatched Asset is at the route's start; masking against a position
		// at the *end* vertex collapses the remaining geometry to that single
		// point, duplicated — same projection `computeRouteProgress` (via
		// `maskTravelledPortion`) applies to the untouched original.
		const result = build({ positions: { a1: { lat: 1, lon: 1 } } })
		expect(result.features[0]?.geometry.coordinates).toEqual([
			[1, 1],
			[1, 1],
		])
	})

	it('drops a route entirely once masking collapses it below 2 valid vertices', () => {
		const result = build({
			routes: [
				{
					...baseRoute,
					geometry: { type: 'LineString', coordinates: [[0, 0]] },
				},
			],
		})
		expect(result.features).toEqual([])
	})

	it('carries the targetAssetId through for a moving-target dispatch (ETA badge)', () => {
		const result = build({
			activeAssignmentById: new Map([
				['pa1', { ...baseAssignment, poiId: null, targetAssetId: 'a2' }],
			]),
		})
		expect(result.features[0]?.properties.targetAssetId).toBe('a2')
		expect(result.features[0]?.properties.poiId).toBeNull()
	})
})
