import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import {
	MARKER_BACKGROUND_LAYER_ID,
	MARKER_CLUSTER_CIRCLE_LAYER_ID,
	MARKER_CLUSTER_COUNT_LAYER_ID,
	MARKER_ICON_LAYER_ID,
	MARKER_PULSE_LAYER_ID,
	MARKER_SOURCE_ID,
} from '../lib/marker-feature'
import { SELF_MARKER_SOURCE_ID } from '../lib/self-marker-feature'
import { ZONE_SOURCE_ID } from '../lib/zone-feature'
import {
	DESTINATION_LAT,
	DESTINATION_LON,
	GeoJSONSource,
	Layer,
	mockAssetDetailSheet,
	mockCameraFlyTo,
	mockData,
	mockGetClusterExpansionZoom,
	mockPoiDestinationSheet,
	mockZoneDetailsSheet,
	poiTypeFixture,
	readingFixture,
	renderMapScreen,
	zoneFixture,
	zoneTypeFixture,
} from './MapScreen.test-harness'

// Moyen+POI markers, migrated off ViewAnnotation onto one shared
// GeoJSONSource+SymbolLayer. Label collision itself is now handled natively
// (textOptional/symbolSortKey — no JS-side heuristic left to unit test, per
// the decision retiring lib/label-declutter.ts); this only checks
// MapScreen builds the combined source's `data` correctly.
describe('MapScreen Moyen/POI marker source', () => {
	function markerSource(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root.findAllByType(GeoJSONSource).find((el) => el.props.id === MARKER_SOURCE_ID)
	}

	it('combines Moyens and POIs into one FeatureCollection', async () => {
		mockData.moyens = [
			{
				assetId: 'asset-boat',
				assetName: 'Bateau 1',
				icon: 'Ship',
				color: '#16a34a',
				lat: 46.1,
				lon: 5.2,
			},
		]
		const { renderer } = await renderMapScreen(readingFixture())

		const features = markerSource(renderer)?.props.data.features as GeoJSON.Feature[]
		expect(features).toHaveLength(2)
		const moyenFeature = features.find((f) => f.properties?.kind === 'moyen')
		const poiFeature = features.find((f) => f.properties?.kind === 'poi')
		expect(moyenFeature?.properties?.moyenAssetId).toBe('asset-boat')
		expect(moyenFeature?.properties?.icon).toBe('poi-ship')
		expect(moyenFeature?.properties?.iconColor).toBe('#16a34a')
		expect(moyenFeature?.geometry).toEqual({ type: 'Point', coordinates: [5.2, 46.1] })
		expect(poiFeature?.properties?.poiId).toBe('poi-1')
		expect(poiFeature?.geometry).toEqual({
			type: 'Point',
			coordinates: [DESTINATION_LON, DESTINATION_LAT],
		})
	})

	it("hides the marker for the caller's own assigned Moyen, keeping other Moyens and the Soi marker", async () => {
		mockData.myCurrentAssignment = { assetId: 'asset-mine' }
		mockData.moyens = [
			{
				assetId: 'asset-mine',
				assetName: 'Mon Moyen',
				icon: 'Ship',
				color: '#16a34a',
				lat: 46.1,
				lon: 5.2,
			},
			{
				assetId: 'asset-boat',
				assetName: 'Bateau 1',
				icon: 'Ship',
				color: '#16a34a',
				lat: 46.2,
				lon: 5.3,
			},
		]
		const { renderer } = await renderMapScreen(readingFixture())

		const features = markerSource(renderer)?.props.data.features as GeoJSON.Feature[]
		const moyenIds = features
			.filter((f) => f.properties?.kind === 'moyen')
			.map((f) => f.properties?.moyenAssetId)
		// The own assigned Moyen's marker is dropped (it stacked under the Soi arrow);
		// every other Moyen still shows.
		expect(moyenIds).toContain('asset-boat')
		expect(moyenIds).not.toContain('asset-mine')
		// The Soi marker (own position + heading arrow) is untouched.
		const hasSelfMarker = renderer.root
			.findAllByType(GeoJSONSource)
			.some((el) => el.props.id === SELF_MARKER_SOURCE_ID)
		expect(hasSelfMarker).toBe(true)
	})

	it('hides no Moyen when the caller has no current assignment', async () => {
		mockData.myCurrentAssignment = null
		mockData.moyens = [
			{
				assetId: 'asset-boat',
				assetName: 'Bateau 1',
				icon: 'Ship',
				color: '#16a34a',
				lat: 46.1,
				lon: 5.2,
			},
		]
		const { renderer } = await renderMapScreen(readingFixture())

		const features = markerSource(renderer)?.props.data.features as GeoJSON.Feature[]
		const moyenIds = features
			.filter((f) => f.properties?.kind === 'moyen')
			.map((f) => f.properties?.moyenAssetId)
		expect(moyenIds).toContain('asset-boat')
	})

	it("maps a POI's icon to its Type's sprite name and color", async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		const features = markerSource(renderer)?.props.data.features as GeoJSON.Feature[]
		const poiFeature = features.find((f) => f.properties?.kind === 'poi')
		expect(poiFeature?.properties?.icon).toBe('poi-flag')
		expect(poiFeature?.properties?.iconColor).toBe(poiTypeFixture().color)
	})

	// follow-up — dense areas collapse overlapping markers into count
	// bubbles instead of piling icons/chips on top of each other.
	function markerLayer(renderer: TestRenderer.ReactTestRenderer, id: string) {
		return renderer.root.findAllByType(Layer).find((el) => el.props.id === id)
	}

	it('enables clustering on the marker source', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		const source = markerSource(renderer)
		expect(source?.props.cluster).toBe(true)
		// The dispatch-urgency signal is aggregated onto each cluster so a bubble
		// hiding a dispatched POI can still be flagged.
		expect(source?.props.clusterProperties).toHaveProperty('hasActiveAssignment')
	})

	it('filters the per-marker layers to unclustered points, and the cluster layers to clusters', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		for (const id of [MARKER_BACKGROUND_LAYER_ID, MARKER_ICON_LAYER_ID]) {
			const filter = JSON.stringify(markerLayer(renderer, id)?.props.filter) // And not ranked
			expect(filter).toContain('["!",["has","point_count"]]')
		}
		for (const id of [MARKER_CLUSTER_CIRCLE_LAYER_ID, MARKER_CLUSTER_COUNT_LAYER_ID]) {
			expect(markerLayer(renderer, id)?.props.filter).toEqual(['has', 'point_count'])
		}
	})

	it('gates the pulse ring in its filter, not a data-driven paint value, so its transition never crashes maplibre v11', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		// The dispatch gate must live in the filter (unclustered AND dispatched) — see
		// the layer's own comment: a paint `-transition` on a *data-driven* property
		// segfaults maplibre v11's native binding at map mount.
		const pulse = markerLayer(renderer, MARKER_PULSE_LAYER_ID)
		expect(pulse?.props.filter).toEqual([
			'all',
			['!', ['has', 'point_count']],
			['==', ['get', 'hasActiveAssignment'], true],
		])
		// Guard the crash invariant directly: the transitioned paint props stay plain
		// scalars (not `['case', …]`/`['get', …]` expressions).
		const paint = pulse?.props.paint as Record<string, unknown>
		expect(paint['circle-stroke-opacity-transition']).toBeDefined()
		expect(typeof paint['circle-stroke-opacity']).toBe('number')
		expect(paint['circle-radius-transition']).toBeDefined()
		expect(typeof paint['circle-radius']).toBe('number')
	})

	it('sets a served text-font on the cluster count, so its glyph fetch never drops the bucket', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		const countLayer = markerLayer(renderer, MARKER_CLUSTER_COUNT_LAYER_ID)
		expect(countLayer?.props.layout['text-field']).toEqual(['get', 'point_count_abbreviated'])
		expect(countLayer?.props.layout['text-font']).toEqual(['Noto Sans Bold'])
	})

	it('zooms in to the cluster expansion level when a cluster bubble is tapped', async () => {
		mockGetClusterExpansionZoom.mockResolvedValue(14)
		const { renderer } = await renderMapScreen(readingFixture())

		await act(async () => {
			markerSource(renderer)?.props.onPress({
				nativeEvent: {
					features: [
						{
							properties: { point_count: 5, cluster_id: 42 },
							geometry: { type: 'Point', coordinates: [5.6, 46.5] },
						},
					],
				},
			})
			await Promise.resolve()
			await Promise.resolve()
		})

		expect(mockGetClusterExpansionZoom).toHaveBeenCalledWith(42)
		expect(mockCameraFlyTo).toHaveBeenLastCalledWith({ center: [5.6, 46.5], zoom: 14 })
	})

	it('does not open the POI sheet when a cluster (not a POI) is tapped', async () => {
		mockGetClusterExpansionZoom.mockResolvedValue(14)
		const { renderer } = await renderMapScreen(readingFixture())

		await act(async () => {
			markerSource(renderer)?.props.onPress({
				nativeEvent: {
					features: [
						{
							properties: { point_count: 3, cluster_id: 7 },
							geometry: { type: 'Point', coordinates: [5.6, 46.5] },
						},
					],
				},
			})
			await Promise.resolve()
		})

		const lastSheetProps = mockPoiDestinationSheet.mock.calls.at(-1)?.[0] as
			| { visible: boolean }
			| undefined
		expect(lastSheetProps?.visible).not.toBe(true)
	})

	it('opens the Moyen detail sheet with the tapped Moyen when a Moyen marker is tapped', async () => {
		mockData.moyens = [
			{
				assetId: 'asset-2',
				assetName: 'Ambulance 2',
				icon: 'Ambulance',
				color: '#16a34a',
				lat: 46.1,
				lon: 5.2,
				lastCapturedAt: new Date(Date.now() - 120_000).toISOString(),
			},
		]
		mockData.roster = [
			{
				assetId: 'asset-2',
				userName: 'Jean Dupont',
				statusLabel: 'En intervention',
				statusColor: '#16a34a',
				statusCode: 'active',
			},
		]
		const { renderer } = await renderMapScreen(readingFixture())

		await act(async () => {
			markerSource(renderer)?.props.onPress({
				nativeEvent: {
					features: [
						{
							properties: { kind: 'moyen', moyenAssetId: 'asset-2' },
							geometry: { type: 'Point', coordinates: [5.2, 46.1] },
						},
					],
				},
			})
			await Promise.resolve()
		})

		const props = mockAssetDetailSheet.mock.calls.at(-1)?.[0] as
			| {
					visible: boolean
					asset: {
						name: string
						crew: { userName: string }[]
						status: { label: string | null }
					} | null
			  }
			| undefined
		expect(props?.visible).toBe(true)
		expect(props?.asset?.name).toBe('Ambulance 2')
		expect(props?.asset?.crew).toEqual([{ userName: 'Jean Dupont' }])
		expect(props?.asset?.status.label).toBe('En intervention')
	})

	it('empties a name when its own label toggle is off, keeping the marker itself', async () => {
		mockData.moyens = [
			{
				assetId: 'asset-boat',
				assetName: 'Bateau 1',
				icon: 'Ship',
				color: '#16a34a',
				lat: 46.1,
				lon: 5.2,
			},
		]
		const { renderer } = await renderMapScreen(readingFixture())

		await act(() => {
			renderer.root.findByProps({ testID: 'map-settings-trigger' }).props.onPress()
		})
		await act(() => {
			renderer.root.findByProps({ testID: 'map-labels-moyen' }).props.onValueChange()
		})
		await act(() => {
			renderer.root.findByProps({ testID: 'map-labels-poi' }).props.onValueChange()
		})

		const features = markerSource(renderer)?.props.data.features as GeoJSON.Feature[]
		expect(features.every((f) => f.properties?.name === '')).toBe(true)
		expect(features).toHaveLength(2)
	})

	it("keeps a dispatched POI's name visible and switches its treatment even with labels toggled off", async () => {
		mockData.activeDispatches = [{ poiId: 'poi-1' }]
		const { renderer } = await renderMapScreen(readingFixture())

		await act(() => {
			renderer.root.findByProps({ testID: 'map-settings-trigger' }).props.onPress()
		})
		await act(() => {
			renderer.root.findByProps({ testID: 'map-labels-poi' }).props.onValueChange()
		})

		const features = markerSource(renderer)?.props.data.features as GeoJSON.Feature[]
		const poiFeature = features.find((f) => f.properties?.kind === 'poi')
		expect(poiFeature?.properties?.name).toBe('Poste de secours')
		expect(poiFeature?.properties?.hasActiveAssignment).toBe(true)
	})
})
describe('MapScreen Zone rendering', () => {
	function zoneSource(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root.findAllByType(GeoJSONSource).find((el) => el.props.id === ZONE_SOURCE_ID)
	}

	it('renders no zone features when none are active', async () => {
		mockData.zones = []
		const { renderer } = await renderMapScreen(readingFixture())

		expect(zoneSource(renderer)?.props.data.features).toEqual([])
	})

	it('filters out a raised zone client-side, same as App PC', async () => {
		mockData.zones = [zoneFixture({ id: 'zone-1', status: 'levé' })]
		const { renderer } = await renderMapScreen(readingFixture())

		expect(zoneSource(renderer)?.props.data.features).toEqual([])
	})

	it('renders an active zone styled from its own Zone Type', async () => {
		mockData.zones = [zoneFixture({ id: 'zone-1', status: 'actif' })]
		mockData.zoneTypes = [zoneTypeFixture()]
		const { renderer } = await renderMapScreen(readingFixture())

		const features = zoneSource(renderer)?.props.data.features as GeoJSON.Feature[]
		expect(features).toHaveLength(1)
		expect(features[0]?.properties).toMatchObject({
			zoneId: 'zone-1',
			strokeColor: zoneTypeFixture().strokeColor,
			strokeWidth: zoneTypeFixture().strokeWidth,
			strokeStyle: zoneTypeFixture().strokeStyle,
			fillColor: zoneTypeFixture().fillColor,
		})
	})

	it('opens ZoneDetailsSheet with the tapped Zone once its source fires onPress', async () => {
		mockData.zones = [zoneFixture({ id: 'zone-1', status: 'actif' })]
		mockData.zoneTypes = [zoneTypeFixture()]
		const { renderer } = await renderMapScreen(readingFixture())

		expect(mockZoneDetailsSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ visible: false, zone: null }),
		)

		await act(() => {
			zoneSource(renderer)?.props.onPress({
				nativeEvent: { features: [{ properties: { zoneId: 'zone-1' } }] },
			})
		})

		expect(mockZoneDetailsSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({
				visible: true,
				zone: expect.objectContaining({ id: 'zone-1' }),
			}),
		)
	})
})
