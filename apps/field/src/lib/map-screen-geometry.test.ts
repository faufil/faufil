import {
	ARRIVAL_ZONE_VISIBILITY_RADIUS_METERS,
	buildAccuracyCircleGeoJSON,
	buildMapMarkerFeatureCollection,
	buildZoneTypeById,
	filterPoisWithCoords,
	resolveArrivalZoneCircle,
	selectActiveZones,
	selectRouteTraceGeoJSON,
} from './map-screen-geometry'

describe('filterPoisWithCoords', () => {
	it('drops a POI with no coordinates yet', () => {
		const pois = [
			{ id: 'a', lat: 1, lon: 2 },
			{ id: 'b', lat: null, lon: null },
			{ id: 'c', lat: 3, lon: null },
		]
		expect(filterPoisWithCoords(pois)).toEqual([{ id: 'a', lat: 1, lon: 2 }])
	})

	it('returns an empty array for undefined input', () => {
		expect(filterPoisWithCoords(undefined)).toEqual([])
	})
})

describe('selectActiveZones', () => {
	it('keeps only status === actif', () => {
		const zones = [
			{ id: 'z1', status: 'actif' },
			{ id: 'z2', status: 'levé' },
		]
		expect(selectActiveZones(zones)).toEqual([{ id: 'z1', status: 'actif' }])
	})

	it('returns an empty array for undefined input', () => {
		expect(selectActiveZones(undefined)).toEqual([])
	})
})

describe('buildZoneTypeById', () => {
	it('indexes zone types by id', () => {
		const zoneTypes = [{ id: 'zt1', name: 'Rouge' }]
		const byId = buildZoneTypeById(zoneTypes)
		expect(byId.get('zt1')).toEqual({ id: 'zt1', name: 'Rouge' })
		expect(byId.get('missing')).toBeUndefined()
	})

	it('returns an empty map for undefined input', () => {
		expect(buildZoneTypeById(undefined).size).toBe(0)
	})
})

describe('selectRouteTraceGeoJSON', () => {
	it('returns an empty collection when no route matches', () => {
		expect(selectRouteTraceGeoJSON(undefined, 'assignment-1', undefined)).toEqual({
			type: 'FeatureCollection',
			features: [],
		})
	})

	it('returns the geoJSON half of buildRouteTraceGeoJSON for a matching ok route', () => {
		const route = {
			id: 'route-1',
			poiAssignmentId: 'assignment-1',
			status: 'ok' as const,
			geometry: {
				type: 'LineString' as const,
				coordinates: [
					[4.85, 45.75],
					[4.86, 45.76],
				] as [number, number][],
			},
			durationSeconds: 60,
			distanceMeters: 100,
			steps: null,
			profile: 'pedestrian' as const,
			activeZoneIds: [],
			computedAt: new Date().toISOString(),
			createdAt: new Date().toISOString(),
		}
		const result = selectRouteTraceGeoJSON([route], 'assignment-1', undefined)
		expect(result.features).toHaveLength(1)
		expect(result.features[0]?.id).toBe('assignment-1')
	})
})

describe('buildAccuracyCircleGeoJSON', () => {
	it('returns an empty collection when there is no reading', () => {
		expect(buildAccuracyCircleGeoJSON(null)).toEqual({ type: 'FeatureCollection', features: [] })
	})

	it('draws a circle around the reading at its own accuracy', () => {
		const result = buildAccuracyCircleGeoJSON({ lat: 45.75, lon: 4.85, accuracy: 10 })
		expect(result.features).toHaveLength(1)
		expect(result.features[0]?.geometry.type).toBe('Polygon')
	})
})

describe('resolveArrivalZoneCircle', () => {
	const destination = { lat: 45.75, lon: 4.85, arrivedAt: null }

	it('does not show when there is no destination', () => {
		const result = resolveArrivalZoneCircle({
			myDestination: null,
			hasDestinationPoiType: true,
			distanceMeters: 10,
		})
		expect(result.show).toBe(false)
		expect(result.geoJSON.features).toHaveLength(0)
	})

	it('does not show when already arrived', () => {
		const result = resolveArrivalZoneCircle({
			myDestination: { ...destination, arrivedAt: new Date().toISOString() },
			hasDestinationPoiType: true,
			distanceMeters: 10,
		})
		expect(result.show).toBe(false)
	})

	it('does not show past the visibility radius', () => {
		const result = resolveArrivalZoneCircle({
			myDestination: destination,
			hasDestinationPoiType: true,
			distanceMeters: ARRIVAL_ZONE_VISIBILITY_RADIUS_METERS + 1,
		})
		expect(result.show).toBe(false)
	})

	it('shows and draws a circle once within the visibility radius', () => {
		const result = resolveArrivalZoneCircle({
			myDestination: destination,
			hasDestinationPoiType: true,
			distanceMeters: ARRIVAL_ZONE_VISIBILITY_RADIUS_METERS - 1,
		})
		expect(result.show).toBe(true)
		expect(result.geoJSON.features).toHaveLength(1)
	})
})

describe('buildMapMarkerFeatureCollection', () => {
	it('drops the self-assigned Moyen and skips a POI whose Type vanished', () => {
		const result = buildMapMarkerFeatureCollection({
			moyens: [
				{
					assetId: 'asset-mine',
					assetName: 'Mine',
					lat: 1,
					lon: 2,
					icon: 'Truck',
					color: '#fff',
					lastCapturedAt: new Date().toISOString(),
				},
				{
					assetId: 'asset-other',
					assetName: 'Other',
					lat: 3,
					lon: 4,
					icon: 'Truck',
					color: '#fff',
					lastCapturedAt: new Date().toISOString(),
				},
			],
			selfAssignedMoyenAssetId: 'asset-mine',
			poisWithCoords: [
				{ id: 'poi-1', name: 'A', lat: 1, lon: 2, poiTypeId: 'type-1' },
				{ id: 'poi-2', name: 'B', lat: 1, lon: 2, poiTypeId: 'missing-type' },
			],
			poiTypeById: new Map([['type-1', { icon: 'Flag' as const, color: '#dc2626' }]]),
			dispatchedPoiIds: new Set(['poi-1']),
			showMoyenLabels: true,
			showPoiLabels: true,
			pendingPois: [],
			outboxEntries: [],
		})

		const kinds = result.features.map((feature) => feature.properties.kind)
		expect(kinds).toEqual(['moyen', 'poi'])
		expect(
			result.features.find((f) => f.properties.kind === 'moyen')?.properties.moyenAssetId,
		).toBe('asset-other')
		const poiFeature = result.features.find((f) => f.properties.kind === 'poi')
		expect(poiFeature?.properties.hasActiveAssignment).toBe(true)
	})

	it('marks a Moyen stale using getPresenceTier against its own lastCapturedAt', () => {
		const staleTimestamp = new Date(Date.now() - 60 * 60_000).toISOString()
		const result = buildMapMarkerFeatureCollection({
			moyens: [
				{
					assetId: 'asset-1',
					assetName: 'A',
					lat: 1,
					lon: 2,
					icon: 'Truck',
					color: '#fff',
					lastCapturedAt: staleTimestamp,
				},
			],
			selfAssignedMoyenAssetId: undefined,
			poisWithCoords: [],
			poiTypeById: new Map(),
			dispatchedPoiIds: new Set(),
			showMoyenLabels: true,
			showPoiLabels: true,
			pendingPois: [],
			outboxEntries: [],
		})
		expect(result.features[0]?.properties.stale).toBe(true)
	})
})
