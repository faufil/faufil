import { EARTH_RADIUS_METERS } from '@faufil/domain'
import { Text } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { metersPerPixel } from '../lib/scale-bar'
import {
	Camera,
	DESTINATION_LAT,
	DESTINATION_LON,
	i18n,
	mockCameraFlyTo,
	mockData,
	readingFixture,
	renderMapScreen,
	tree,
} from './MapScreen.test-harness'

describe('MapScreen center-on-me button', () => {
	it('flies the camera to the current position when pressed', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		await act(() => {
			renderer.root
				.findByProps({ accessibilityLabel: i18n.t('field.map.centerOnMe') })
				.props.onPress()
		})

		expect(mockCameraFlyTo).toHaveBeenCalledWith({
			center: [DESTINATION_LON, DESTINATION_LAT],
			zoom: 15,
		})
	})

	it('is hidden entirely when no position is known yet, rather than shown as a no-op', async () => {
		const { renderer } = await renderMapScreen(null)

		expect(
			renderer.root.findAllByProps({ accessibilityLabel: i18n.t('field.map.centerOnMe') }),
		).toHaveLength(0)
	})
})
describe('MapScreen operation-wide camera framing before any GPS fix', () => {
	it('centers on the single known POI at a fixed zoom when nothing else is known yet', async () => {
		// beforeEach already seeds mockData.pois with a single POI at
		// DESTINATION_LAT/LON and mockData.moyens as empty — a single-point
		// framing case.
		const { renderer } = await renderMapScreen(null)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([DESTINATION_LON, DESTINATION_LAT])
		expect(camera.props.zoom).toBe(15)
		expect(camera.props.bounds).toBeUndefined()
		// A real framing already exists (the default POI): the
		// full-screen acquisition placeholder must stay out of the way.
		expect(renderer.root.findAllByProps({ testID: 'map-acquisition-placeholder' })).toHaveLength(0)
	})

	it('frames a bounding box around every known Moyen/POI when they span an area', async () => {
		mockData.moyens = [
			{
				assetId: 'asset-boat',
				assetName: 'Bateau 1',
				icon: 'Ship',
				color: '#16a34a',
				lat: DESTINATION_LAT + 1,
				lon: DESTINATION_LON + 1,
			},
		]
		const { renderer } = await renderMapScreen(null)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toBeUndefined()
		expect(camera.props.bounds).toBeDefined()
		const [west, south, east, north] = camera.props.bounds as [number, number, number, number]
		expect(west).toBeLessThan(DESTINATION_LON)
		expect(south).toBeLessThan(DESTINATION_LAT)
		expect(east).toBeGreaterThan(DESTINATION_LON + 1)
		expect(north).toBeGreaterThan(DESTINATION_LAT + 1)
	})

	// The Opération's declared Périmètre now sits ahead of the
	// Moyens/POI extent in the fallback chain (resolveOperationMapFraming).
	it('frames on the Opération Périmètre when one is declared, even with a positioned POI also available', async () => {
		mockData.operation.perimeter = { west: 2, south: 45, east: 3, north: 46 }
		const { renderer } = await renderMapScreen(null)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toBeUndefined()
		expect(camera.props.bounds).toEqual([2, 45, 3, 46])
	})

	it('falls back to the Moyens/POI extent when no Périmètre is declared', async () => {
		mockData.operation.perimeter = null
		mockData.pois = []
		mockData.moyens = [
			{
				assetId: 'asset-boat',
				assetName: 'Bateau 1',
				icon: 'Ship',
				color: '#16a34a',
				lat: DESTINATION_LAT,
				lon: DESTINATION_LON,
			},
		]
		const { renderer } = await renderMapScreen(null)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([DESTINATION_LON, DESTINATION_LAT])
	})

	// Before this ticket, the Camera was simply left fully unset in
	// this scenario, which MapLibre resolves to its own hardcoded (0, 0)
	// world view (the audit's own "planète entière" complaint). The Camera
	// itself is still left unset here (nothing real exists to frame it on),
	// but it's now covered end-to-end by an explicit full-screen acquisition
	// placeholder instead of ever being shown to the user.
	it('shows the full-screen acquisition placeholder instead of an unset Camera when nothing is known at all', async () => {
		mockData.pois = []
		mockData.moyens = []
		mockData.operation.perimeter = null
		const { renderer } = await renderMapScreen(null)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toBeUndefined()
		expect(camera.props.zoom).toBeUndefined()
		expect(camera.props.bounds).toBeUndefined()

		const placeholder = renderer.root.findByProps({ testID: 'map-acquisition-placeholder' })
		const texts = placeholder.findAllByType(Text).map((el) => el.props.children)
		expect(texts).toContain(i18n.t('field.map.locating'))
	})

	it('shows the "en attente d\'affectation" message in the full-screen placeholder when there is also no current Assignment', async () => {
		mockData.pois = []
		mockData.moyens = []
		mockData.operation.perimeter = null
		mockData.myCurrentAssignment = null
		const { renderer } = await renderMapScreen(null)

		const placeholder = renderer.root.findByProps({ testID: 'map-acquisition-placeholder' })
		const texts = placeholder.findAllByType(Text).map((el) => el.props.children)
		expect(texts).toContain(i18n.t('field.asset.waiting'))
		expect(texts).not.toContain(i18n.t('field.map.locating'))
	})

	it('prefers a live position fix over operation framing once one is known', async () => {
		mockData.moyens = [
			{
				assetId: 'asset-boat',
				assetName: 'Bateau 1',
				icon: 'Ship',
				color: '#16a34a',
				lat: DESTINATION_LAT + 1,
				lon: DESTINATION_LON + 1,
			},
		]
		const { renderer } = await renderMapScreen(readingFixture())

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([DESTINATION_LON, DESTINATION_LAT])
		expect(camera.props.bounds).toBeUndefined()
	})
})
describe('MapScreen camera follow disengage on manual pan', () => {
	function panMap(renderer: TestRenderer.ReactTestRenderer) {
		const map = renderer.root.findByProps({ testID: 'map-libre-map' })
		return act(() => {
			map.props.onRegionDidChange({
				nativeEvent: {
					zoom: 15,
					center: [DESTINATION_LON + 1, DESTINATION_LAT + 1],
					bearing: 0,
					pitch: 0,
					bounds: {
						ne: [DESTINATION_LON + 1, DESTINATION_LAT + 1],
						sw: [DESTINATION_LON + 1, DESTINATION_LAT + 1],
					},
					animated: false,
					userInteraction: true,
				},
			})
		})
	}

	it('stops recentering on a new position fix once the user has manually panned away', async () => {
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		await panMap(renderer)

		await act(() => {
			renderer.update(
				tree(queryClient, readingFixture({ lat: DESTINATION_LAT + 0.01, lon: DESTINATION_LON })),
			)
		})

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toBeUndefined()
		expect(camera.props.zoom).toBeUndefined()
	})

	it('resumes following once "Centrer sur ma position" is pressed again', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await panMap(renderer)

		await act(() => {
			renderer.root
				.findByProps({ accessibilityLabel: i18n.t('field.map.centerOnMe') })
				.props.onPress()
		})

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([DESTINATION_LON, DESTINATION_LAT])
		expect(camera.props.zoom).toBe(15)
	})

	it('still follows on first launch, before any manual pan has happened', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([DESTINATION_LON, DESTINATION_LAT])
		expect(camera.props.zoom).toBe(15)
	})

	it('re-arms on a newly selected "Localiser" target, taking priority over a prior manual pan', async () => {
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		await panMap(renderer)

		await act(() => {
			renderer.update(
				tree(queryClient, readingFixture(), null, {
					id: 'poi-1',
					lat: 46.5,
					lon: 5.6,
				}),
			)
		})

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([5.6, 46.5])
		expect(camera.props.zoom).toBe(15)
	})

	it('disengages again from a located target once the user pans away from it too', async () => {
		mockData.moyens = [
			{
				assetId: 'asset-2',
				assetName: 'Ambulance 2',
				icon: 'Ambulance',
				color: '#16a34a',
				lat: 46.1,
				lon: 5.2,
			},
		]
		const { renderer } = await renderMapScreen(readingFixture(), {
			id: 'asset-2',
			name: 'Ambulance 2',
			crewUserIds: ['user-other'],
		})
		expect(renderer.root.findByType(Camera).props.center).toEqual([5.2, 46.1])

		await panMap(renderer)

		expect(renderer.root.findByType(Camera).props.center).toBeUndefined()
	})
})
describe('MapScreen manual-pan disengage during the gesture, not after it', () => {
	// Exact inverse of `haversineDistanceMeters` for a pure east-west offset
	// (dLat = 0) — builds a synthetic map center a known ground distance away
	// from a reference point, so the pixel-threshold tests below can construct
	// gesture frames a known number of pixels apart without re-deriving the
	// projection math themselves.
	function lonOffsetDegForDistance(distanceMeters: number, latitudeDeg: number): number {
		const latRad = (latitudeDeg * Math.PI) / 180
		const dLon =
			2 * Math.asin(Math.sin(distanceMeters / (2 * EARTH_RADIUS_METERS)) / Math.cos(latRad))
		return (dLon * 180) / Math.PI
	}

	function centerAtPixelOffset(
		fromLat: number,
		fromLon: number,
		zoom: number,
		pixels: number,
	): [number, number] {
		const distanceMeters = pixels * metersPerPixel(zoom, fromLat)
		return [fromLon + lonOffsetDegForDistance(distanceMeters, fromLat), fromLat]
	}

	function fireRegionIsChanging(
		renderer: TestRenderer.ReactTestRenderer,
		center: [number, number],
		zoom: number,
		bearing = 0,
	) {
		const map = renderer.root.findByProps({ testID: 'map-libre-map' })
		return act(() => {
			map.props.onRegionIsChanging({
				nativeEvent: {
					zoom,
					center,
					bearing,
					pitch: 0,
					bounds: { ne: center, sw: center },
					animated: false,
					userInteraction: true,
				},
			})
		})
	}

	// Drags the map by `pixels` at `zoom`, over two continuous frames — the
	// first establishes the gesture's own baseline center (the "première trame
	// userInteraction: true après une période sans geste" this ticket asks
	// for), the second carries the actual translation — mirroring what
	// `onRegionIsChanging`'s real continuous stream delivers, never a single
	// jump straight to the destination.
	async function dragPixels(
		renderer: TestRenderer.ReactTestRenderer,
		pixels: number,
		zoom: number,
	) {
		await fireRegionIsChanging(renderer, [DESTINATION_LON, DESTINATION_LAT], zoom)
		await fireRegionIsChanging(
			renderer,
			centerAtPixelOffset(DESTINATION_LAT, DESTINATION_LON, zoom, pixels),
			zoom,
		)
	}

	it('does not disengage follow on a drag below the 20px threshold at zoom 15', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await dragPixels(renderer, 10, 15)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([DESTINATION_LON, DESTINATION_LAT])
	})

	it('does not disengage follow once a short drag settles either — the threshold re-applies at onRegionDidChange, not just mid-gesture', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await dragPixels(renderer, 10, 15)

		// The settle event a real short gesture ends with — same final
		// position as the mid-gesture frames above, still under threshold.
		// Before this ticket, `handleRegionDidChange` disengaged
		// unconditionally on any `userInteraction: true`, which would have
		// undone the mid-gesture threshold check right here.
		const map = renderer.root.findByProps({ testID: 'map-libre-map' })
		await act(() => {
			map.props.onRegionDidChange({
				nativeEvent: {
					zoom: 15,
					center: centerAtPixelOffset(DESTINATION_LAT, DESTINATION_LON, 15, 10),
					bearing: 0,
					pitch: 0,
					bounds: {
						ne: [DESTINATION_LON, DESTINATION_LAT],
						sw: [DESTINATION_LON, DESTINATION_LAT],
					},
					animated: false,
					userInteraction: true,
				},
			})
		})

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([DESTINATION_LON, DESTINATION_LAT])
	})

	it('disengages follow on a drag past the 20px threshold at zoom 15, even before onRegionDidChange ever fires', async () => {
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		await dragPixels(renderer, 40, 15)

		// The exact bug this ticket fixes: a fresh position fix landing
		// mid-gesture, with onRegionDidChange never having fired at all, must
		// not snap the camera back under the user's finger.
		await act(() => {
			renderer.update(
				tree(queryClient, readingFixture({ lat: DESTINATION_LAT + 0.01, lon: DESTINATION_LON })),
			)
		})

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toBeUndefined()
	})

	it('does not disengage follow on a drag below the 20px threshold at zoom 17', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await dragPixels(renderer, 10, 17)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([DESTINATION_LON, DESTINATION_LAT])
	})

	it('disengages follow on a drag past the 20px threshold at zoom 17', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await dragPixels(renderer, 40, 17)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toBeUndefined()
	})

	it('disengages follow immediately on a pinch-zoom gesture, without the pixel threshold', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await fireRegionIsChanging(renderer, [DESTINATION_LON, DESTINATION_LAT], 15)
		await fireRegionIsChanging(renderer, [DESTINATION_LON, DESTINATION_LAT], 16)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toBeUndefined()
	})

	it('disengages follow immediately on a rotation gesture, without the pixel threshold', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await fireRegionIsChanging(renderer, [DESTINATION_LON, DESTINATION_LAT], 15, 0)
		await fireRegionIsChanging(renderer, [DESTINATION_LON, DESTINATION_LAT], 15, 30)

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toBeUndefined()
	})

	it('re-engages and recenters on retapping "Localiser" on the same already-located Moyen', async () => {
		mockData.moyens = [
			{
				assetId: 'asset-2',
				assetName: 'Ambulance 2',
				icon: 'Ambulance',
				color: '#16a34a',
				lat: 46.1,
				lon: 5.2,
			},
		]
		const locatedAsset = { id: 'asset-2', name: 'Ambulance 2', crewUserIds: ['user-other'] }
		const { renderer, queryClient } = await renderMapScreen(readingFixture(), locatedAsset)
		expect(renderer.root.findByType(Camera).props.center).toEqual([5.2, 46.1])

		await dragPixels(renderer, 40, 15)
		expect(renderer.root.findByType(Camera).props.center).toBeUndefined()

		// MainTabs rebuilds a fresh object on every "Localiser" press, even for
		// the very same Moyen — same id, new reference.
		await act(() => {
			renderer.update(tree(queryClient, readingFixture(), { ...locatedAsset }))
		})

		expect(renderer.root.findByType(Camera).props.center).toEqual([5.2, 46.1])
	})
})
// The on-map "{{name}} localisé" pill was removed; only the camera
// recentering behaviour it accompanied remains (and is covered here).
describe('MapScreen located Asset camera', () => {
	it("centers the Camera on the located Asset's own Moyen position when available", async () => {
		mockData.moyens = [
			{
				assetId: 'asset-2',
				assetName: 'Ambulance 2',
				icon: 'Ambulance',
				color: '#16a34a',
				lat: 46.1,
				lon: 5.2,
			},
		]
		const { renderer } = await renderMapScreen(readingFixture(), {
			id: 'asset-2',
			name: 'Ambulance 2',
			crewUserIds: ['user-other'],
		})

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([5.2, 46.1])
		expect(camera.props.zoom).toBe(15)
	})

	it('cleanly no-ops the camera (falls back to the existing default) when the located Asset has no reported position', async () => {
		mockData.moyens = []
		const { renderer } = await renderMapScreen(readingFixture(), {
			id: 'asset-2',
			name: 'Ambulance 2',
			crewUserIds: ['user-other'],
		})

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([DESTINATION_LON, DESTINATION_LAT])
	})
})
