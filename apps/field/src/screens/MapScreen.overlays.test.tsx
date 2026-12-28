import { Navigation } from 'lucide-react-native'
import { StyleSheet, Text } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { DestinationCard } from '../components/DestinationCard'
import { haversineDistanceMeters } from '../lib/geo'
import { MAP_BOTTOM_ROW_PX, MAP_EDGE_PX } from '../lib/map-chrome-layout'
import {
	DESTINATION_LAT,
	DESTINATION_LON,
	Layer,
	destinationFixture,
	i18n,
	mockData,
	mockPoiDestinationSheet,
	poiTypeFixture,
	readingFixture,
	renderMapScreen,
	routeFixture,
} from './MapScreen.test-harness'

describe('MapScreen empty state', () => {
	function screenText(renderer: TestRenderer.ReactTestRenderer): unknown[] {
		return renderer.root.findAllByType(Text).map((node) => node.props.children)
	}

	it('shows the "no Moyen assigned" message, not the locating spinner, when there is no assignment', async () => {
		mockData.myCurrentAssignment = null
		const { renderer } = await renderMapScreen(null)

		const texts = screenText(renderer)
		expect(texts).toContain(i18n.t('field.asset.waiting'))
		expect(texts).not.toContain(i18n.t('field.map.locating'))
	})

	it('keeps the locating spinner for an assigned Moyen still awaiting its first GPS fix', async () => {
		mockData.myCurrentAssignment = { assetId: 'asset-mine' }
		const { renderer } = await renderMapScreen(null)

		const texts = screenText(renderer)
		expect(texts).toContain(i18n.t('field.map.locating'))
		expect(texts).not.toContain(i18n.t('field.asset.waiting'))
	})

	// A paused (`unavailable`) Moyen transmits nothing: the indeterminate
	// "locating…" spinner is replaced by a definite "not transmitted" state.
	it('shows a definite "not transmitted" state (no spinner) for an assigned Moyen that is paused', async () => {
		mockData.myCurrentAssignment = { assetId: 'asset-mine' }
		const { renderer } = await renderMapScreen(null, null, null, true)

		const texts = screenText(renderer)
		expect(texts).toContain(i18n.t('field.map.locatingPaused'))
		expect(texts).not.toContain(i18n.t('field.map.locating'))
		expect(texts).not.toContain(i18n.t('field.asset.waiting'))
	})
})
describe('MapScreen destination card', () => {
	it('renders no card when there is no active POI assignment', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		expect(renderer.root.findAllByType(DestinationCard)).toHaveLength(0)
	})

	it('renders the card with the destination name and distance, in French', async () => {
		mockData.destination = destinationFixture()
		const { renderer } = await renderMapScreen(readingFixture({ lat: DESTINATION_LAT + 0.01 })) // ~1.1 km

		const cards = renderer.root.findAllByType(DestinationCard)
		expect(cards).toHaveLength(1)
		expect(cards[0].props.poiName).toBe('Poste de secours')
		expect(cards[0].props.eyebrow).toBe(i18n.t('field.destination.title'))
		expect(cards[0].props.distanceLabel).toBe('1,1 km')
		// No route: the distance alone, never « 0 min ».
		expect(cards[0].props.etaLabel).toBeNull()
	})

	it('adds the time left from the route, as the « Moi » tab computes it', async () => {
		mockData.destination = destinationFixture()
		mockData.poiAssignmentRoutes = [routeFixture()] // 300 s
		const { renderer } = await renderMapScreen(readingFixture())

		expect(renderer.root.findByType(DestinationCard).props.etaLabel).toBe('5 min')
	})

	// The acknowledgement is automatic: « En route », no « Accepté ».
	it('reads « En route » once accepted, with no « Accepté » shown', async () => {
		mockData.destination = destinationFixture({ acknowledgedAt: new Date().toISOString() })
		const { renderer } = await renderMapScreen(readingFixture())

		expect(renderer.root.findByType(DestinationCard).props.eyebrow).toBe(
			i18n.t('field.destination.onTheWay'),
		)
		expect(renderer.root.findAllByType(Text).map((n) => n.props.children)).not.toContain('Accepté')
	})

	// Once arrived, "Arrivé" (PoiDestinationSheet's copy) supersedes "En route".
	it('shows the "Arrivé" status once the assignment has arrived', async () => {
		mockData.destination = destinationFixture({
			acknowledgedAt: new Date().toISOString(),
			arrivedAt: new Date().toISOString(),
		})
		const { renderer } = await renderMapScreen(readingFixture())

		const { eyebrow } = renderer.root.findByType(DestinationCard).props
		expect(eyebrow).toBe(i18n.t('field.destination.arrived'))
	})

	it('opens the same PoiDestinationSheet flow when the card text is tapped', async () => {
		mockData.destination = destinationFixture()
		const { renderer } = await renderMapScreen(readingFixture())

		expect(mockPoiDestinationSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ visible: false }),
		)

		await act(() => {
			renderer.root.findByType(DestinationCard).props.onOpen()
		})

		expect(mockPoiDestinationSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({
				visible: true,
				poi: expect.objectContaining({ name: 'Poste de secours' }),
				assignment: expect.objectContaining({ id: 'poi-assignment-1' }),
			}),
		)
	})
})
describe('MapScreen arrival-zone circle', () => {
	it('draws no circle when there is no active destination', async () => {
		mockData.destination = null
		const { renderer } = await renderMapScreen(readingFixture())

		expect(renderer.root.findAllByProps({ id: 'poi-arrival-zone-circle-source' })).toHaveLength(0)
	})

	it('draws a 50m circle around the destination POI once within the visibility radius', async () => {
		mockData.destination = destinationFixture()
		// ~220m from the destination — inside the visibility radius.
		const { renderer } = await renderMapScreen(readingFixture({ lat: DESTINATION_LAT + 0.002 }))

		const source = renderer.root.findByProps({ id: 'poi-arrival-zone-circle-source' })
		const [ring] = (source.props.data.features[0].geometry as GeoJSON.Polygon).coordinates
		for (const [lon, lat] of ring ?? []) {
			expect(
				haversineDistanceMeters({ lat: DESTINATION_LAT, lon: DESTINATION_LON }, { lat, lon }),
			).toBeCloseTo(50, 0)
		}
	})

	it('colors the circle using the destination POI Type color', async () => {
		mockData.destination = destinationFixture()
		const { renderer } = await renderMapScreen(readingFixture({ lat: DESTINATION_LAT + 0.002 }))

		const source = renderer.root.findByProps({ id: 'poi-arrival-zone-circle-source' })
		const layer = source.findByType(Layer)
		expect(layer.props.paint['fill-color']).toBe(poiTypeFixture().color)
	})

	it('draws no circle while still far from the destination', async () => {
		mockData.destination = destinationFixture()
		// ~1.1km away — well outside the visibility radius.
		const { renderer } = await renderMapScreen(readingFixture({ lat: DESTINATION_LAT + 0.01 }))

		expect(renderer.root.findAllByProps({ id: 'poi-arrival-zone-circle-source' })).toHaveLength(0)
	})

	it('draws no circle once arrival is already recorded', async () => {
		mockData.destination = destinationFixture({
			acknowledgedAt: new Date().toISOString(),
			arrivedAt: new Date().toISOString(),
		})
		const { renderer } = await renderMapScreen(readingFixture({ lat: DESTINATION_LAT + 0.002 }))

		expect(renderer.root.findAllByProps({ id: 'poi-arrival-zone-circle-source' })).toHaveLength(0)
	})
})
describe('MapScreen scale bar and compass overlays', () => {
	it('shows no scale bar before the map has reported an initial viewport', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		expect(renderer.root.findAllByProps({ testID: 'map-scale-bar' })).toHaveLength(0)
	})

	it('shows a distance-labelled scale bar reflecting the current zoom once the map reports a viewport', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		const map = renderer.root.findByProps({ testID: 'map-libre-map' })

		await act(() => {
			map.props.onRegionDidChange({
				nativeEvent: {
					zoom: 15,
					center: [DESTINATION_LON, DESTINATION_LAT],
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

		const scaleBar = renderer.root.findByProps({ testID: 'map-scale-bar' })
		expect(scaleBar.findByType(Text).props.children).toMatch(/^\d+(\.\d+)? (m|km)$/)
	})

	// Navigation starts only from the destination card's « Naviguer »: no
	// destination, no way in, and never a lone button on the map.
	it('offers « Naviguer » only inside the destination card', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		expect(renderer.root.findAllByType(Navigation)).toHaveLength(0)

		mockData.destination = destinationFixture()
		const withDestination = (await renderMapScreen(readingFixture())).renderer
		const card = withDestination.root.findByType(DestinationCard)
		expect(withDestination.root.findAllByType(Navigation)).toHaveLength(1)
		expect(card.findAllByType(Navigation)).toHaveLength(1)
	})
})
// The status overlay (waiting/paused/locating) used to share its
// `bottom` with the scale bar, and the native MapLibre logo/attribution
// ornaments defaulted onto the scale bar's and centerOnMeFab's own corners:
// whichever rendered later in the tree painted over the others. Fixed by
// reserving distinct bands rather than by any one component knowing about
// the others.
describe('MapScreen bottom-band layout: status overlay vs scale bar/ornaments', () => {
	function bottomOf(style: unknown): number {
		const flattened = StyleSheet.flatten(style) as { bottom?: number }
		if (typeof flattened.bottom !== 'number')
			throw new Error('expected a style with a numeric bottom')
		return flattened.bottom
	}

	// The custom `Text` component (../components/Text) MapScreen.tsx renders
	// wraps react-native's own `Text` internally, so a node found via
	// `findAllByType(Text)` (react-native's) sits one composite layer below
	// the JSX MapScreen.tsx actually wrote — `.parent` lands on that wrapper
	// (still carrying only the pill's own `overlayText` style), not yet the
	// positioned `View` above it. Walk up until a `bottom` shows up, rather
	// than hardcoding how many layers that takes.
	function ancestorBottom(node: TestRenderer.ReactTestInstance): number {
		for (
			let current: TestRenderer.ReactTestInstance | null = node;
			current;
			current = current.parent
		) {
			const flattened = StyleSheet.flatten(current.props.style) as { bottom?: number }
			if (typeof flattened.bottom === 'number') return flattened.bottom
		}
		throw new Error('no ancestor with a numeric `bottom` style found')
	}

	function messagesColumnOf(node: TestRenderer.ReactTestInstance): TestRenderer.ReactTestInstance {
		for (
			let current: TestRenderer.ReactTestInstance | null = node;
			current;
			current = current.parent
		) {
			if (current.props.testID === 'map-messages') return current
		}
		throw new Error('not inside the passing-messages column')
	}

	// centerOnMeFab (48px tall) is the tallest control on the map's bottom row
	// (MAP_BOTTOM_ROW_PX from the edge) — every check below is measured against clearing it.
	const BASE_ROW_BOTTOM_PX = MAP_BOTTOM_ROW_PX
	const BASE_ROW_HEIGHT_PX = 48

	it('positions the "no Moyen assigned" status text above the scale bar row instead of sharing its `bottom`', async () => {
		mockData.myCurrentAssignment = null
		const { renderer } = await renderMapScreen(null)
		const map = renderer.root.findByProps({ testID: 'map-libre-map' })
		await act(() => {
			map.props.onRegionDidChange({
				nativeEvent: {
					zoom: 15,
					center: [DESTINATION_LON, DESTINATION_LAT],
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

		const overlayText = renderer.root
			.findAllByType(Text)
			.find((node) => node.props.children === i18n.t('field.asset.waiting'))
		if (!overlayText) throw new Error('expected the "waiting" overlay text to render')
		const overlayBottom = ancestorBottom(overlayText)
		const scaleBarBottom = bottomOf(
			renderer.root.findByProps({ testID: 'map-scale-bar' }).props.style,
		)

		// Strictly above the base row (scale bar/centerOnMeFab) rather than
		// sharing its exact `bottom` — the ticket's own reported bug (the
		// scale bar's "10000.0 km" label painted over the start of this text).
		expect(overlayBottom).toBeGreaterThanOrEqual(BASE_ROW_BOTTOM_PX + BASE_ROW_HEIGHT_PX)
		expect(overlayBottom).toBeGreaterThan(scaleBarBottom)
	})

	it('moves the native attribution ornament off the scale bar and centerOnMeFab, and drops the logo entirely', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		const map = renderer.root.findByProps({ testID: 'map-libre-map' })

		// Under « Me localiser », level with the scale bar (planche 2): its ~20px
		// button ends below the bottom row, so neither covers the other.
		expect(map.props.attributionPosition.right).toBe(MAP_EDGE_PX)
		expect(map.props.attributionPosition.bottom + 20).toBeLessThanOrEqual(BASE_ROW_BOTTOM_PX)
		// The logo carried no data-source credit (that's what
		// attribution above is for) and never shared the row's height/baseline
		// with the scale bar/centerOnMeFab either side of it; dropped outright
		// rather than repositioned.
		expect(map.props.logo).toBe(false)
		expect(map.props.logoPosition).toBeUndefined()
	})

	// Review round 2 — `isMyRouteComputing` (the pill's own condition) is fully
	// decoupled from both `isPaused` and `!lastReading` (the status overlay's own
	// two non-`waiting` conditions): a Moyen can be paused mid-dispatch while its
	// route is still computing (`asset.setMyStatus` never ends the dispatch), and
	// a freshly-assigned Moyen can have a computing route before its first GPS
	// fix. Both combinations are ordinary operation, not contrived edge cases —
	// and both used to share the exact same `bottom` as `styles.overlay`,
	// reproducing this ticket's original bug against a different second element.
	it('keeps the route-computing pill clear of the status overlay when paused with a route still computing', async () => {
		mockData.destination = destinationFixture()
		mockData.poiAssignmentRoutes = [routeFixture({ status: 'computing' })]
		const { renderer } = await renderMapScreen(readingFixture(), null, null, true)

		const pill = renderer.root.findByProps({ testID: 'route-computing-pill' })
		const overlayText = renderer.root
			.findAllByType(Text)
			.find((node) => node.props.children === i18n.t('field.map.locatingPaused'))
		if (!overlayText) throw new Error('expected the "locatingPaused" overlay text to render')
		// Both sit in the one passing-messages column, which stacks them.
		expect(messagesColumnOf(pill)).toBe(messagesColumnOf(overlayText))
		expect(StyleSheet.flatten(pill.props.style).position).toBeUndefined()
	})

	it('keeps the route-computing pill clear of the status overlay before the first GPS fix', async () => {
		mockData.destination = destinationFixture()
		mockData.poiAssignmentRoutes = [routeFixture({ status: 'computing' })]
		const { renderer } = await renderMapScreen(null)

		const pill = renderer.root.findByProps({ testID: 'route-computing-pill' })
		const overlayText = renderer.root
			.findAllByType(Text)
			.find((node) => node.props.children === i18n.t('field.map.locating'))
		if (!overlayText) throw new Error('expected the "locating" overlay text to render')
		// Both sit in the one passing-messages column, which stacks them.
		expect(messagesColumnOf(pill)).toBe(messagesColumnOf(overlayText))
		expect(StyleSheet.flatten(pill.props.style).position).toBeUndefined()
	})
})
