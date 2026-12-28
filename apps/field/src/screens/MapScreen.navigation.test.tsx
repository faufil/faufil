import type { RouteStep } from '@faufil/domain'
import { Text, TouchableOpacity } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import {
	Camera,
	DESTINATION_LAT,
	destinationFixture,
	i18n,
	mockCompassHeading,
	mockData,
	mockKeepAwake,
	mockedStorage,
	readingFixture,
	renderMapScreen,
	routeFixture,
	tree,
} from './MapScreen.test-harness'

// Navigation starts from « Naviguer » and stops from « Arrêter », in the destination card.
function byTestId(renderer: TestRenderer.ReactTestRenderer, testID: string) {
	const match = (node: TestRenderer.ReactTestInstance) => node.props.testID === testID
	return renderer.root.findAll((node) => match(node) && node.props.onPress, { deep: false })
}

function pressNavToggle(renderer: TestRenderer.ReactTestRenderer) {
	const [stop] = byTestId(renderer, 'destination-card-stop')
	const [target] = stop ? [stop] : byTestId(renderer, 'destination-card-navigate')
	return act(() => {
		target.props.onPress()
	})
}

describe('MapScreen Navigation mode', () => {
	// Navigation only exists with an assigned destination, so every test here needs one.
	beforeEach(() => {
		mockData.destination = destinationFixture()
	})

	it('is north-up and screen-unlocked before navigating, but the heading sensor already runs (always on, feeds the self-marker triangle even north-up)', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		expect(renderer.root.findByType(Camera).props.bearing).toBe(0)
		expect(mockCompassHeading.start).toHaveBeenCalledTimes(1)
		expect(mockKeepAwake.activate).not.toHaveBeenCalled()
		expect(byTestId(renderer, 'destination-card-navigate')[0].props.accessibilityLabel).toBe(
			i18n.t('field.destination.navigate'),
		)
	})

	// Bearing transitions (in either mode) used to snap the Camera
	// straight to each new value; a short declarative animation duration
	// smooths that out.
	it('animates the Camera bearing transition instead of snapping to it', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.duration).toBeGreaterThan(0)
		expect(camera.props.easing).toBe('linear')
	})

	it('entering Navigation mode keeps the screen awake and swaps « Naviguer » for « Arrêter »', async () => {
		const { renderer } = await renderMapScreen(readingFixture({ heading: null, speed: null }))

		await pressNavToggle(renderer)

		expect(mockKeepAwake.activate).toHaveBeenCalledTimes(1)
		expect(mockKeepAwake.deactivate).not.toHaveBeenCalled()
		expect(byTestId(renderer, 'destination-card-navigate')).toHaveLength(0)
		expect(byTestId(renderer, 'destination-card-stop')[0].props.accessibilityLabel).toBe(
			i18n.t('field.destination.stop'),
		)
	})

	it('follows the user at the tighter NAVIGATION_ZOOM once navigating', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		expect(renderer.root.findByType(Camera).props.zoom).toBe(15)

		await pressNavToggle(renderer)

		expect(renderer.root.findByType(Camera).props.zoom).toBe(17)
	})

	it('while navigating, above the speed threshold, Camera bearing follows the GPS course', async () => {
		const { renderer } = await renderMapScreen(readingFixture({ heading: 120, speed: 5 }))

		await pressNavToggle(renderer)

		expect(renderer.root.findByType(Camera).props.bearing).toBe(120)
	})

	it('while navigating, stopped, Camera bearing follows the magnetometer instead of a stale/absent GPS course', async () => {
		const { renderer } = await renderMapScreen(readingFixture({ heading: 120, speed: 0 }))

		await pressNavToggle(renderer)
		const onCompassReading = mockCompassHeading.start.mock.calls[0][1] as (reading: {
			heading: number
			accuracy: number
		}) => void
		await act(() => {
			onCompassReading({ heading: 240, accuracy: 5 })
		})

		expect(renderer.root.findByType(Camera).props.bearing).toBe(240)
	})

	// The "saccadée" rotation fix: a second, distant reading eases toward its target
	// instead of snapping like the very first one legitimately does (nothing to ease from).
	it('smooths a second magnetometer reading rather than snapping straight to it', async () => {
		const { renderer } = await renderMapScreen(readingFixture({ heading: null, speed: 0 }))

		await pressNavToggle(renderer)
		const onCompassReading = mockCompassHeading.start.mock.calls[0][1] as (reading: {
			heading: number
			accuracy: number
		}) => void

		await act(() => {
			onCompassReading({ heading: 0, accuracy: 5 })
		})
		expect(renderer.root.findByType(Camera).props.bearing).toBe(0)

		await act(() => {
			// 170, not 180 — exactly antipodal (180) is an ambiguous tie for
			// "shortest way around", not a meaningful case to assert a direction
			// for here.
			onCompassReading({ heading: 170, accuracy: 5 })
		})

		const bearing = renderer.root.findByType(Camera).props.bearing as number
		expect(bearing).toBeGreaterThan(0)
		expect(bearing).toBeLessThan(170)
	})

	// The other half of the fix: once GPS course is active, a brief
	// dip in speed shouldn't hand bearing back to the magnetometer unless it
	// drops below the (lower) exit threshold; below the enter one is not enough.
	it('keeps following GPS course through a small dip within the hysteresis band', async () => {
		const { renderer, queryClient } = await renderMapScreen(
			readingFixture({ heading: 90, speed: 5 }),
		)

		await pressNavToggle(renderer)
		expect(renderer.root.findByType(Camera).props.bearing).toBe(90)

		await act(() => {
			renderer.update(tree(queryClient, readingFixture({ heading: 90, speed: 0.75 })))
		})

		expect(renderer.root.findByType(Camera).props.bearing).toBe(90)
	})

	it('exiting Navigation mode resets the Camera bearing and releases the screen lock (the heading sensor itself keeps running)', async () => {
		const { renderer } = await renderMapScreen(readingFixture({ heading: 120, speed: 5 }))

		await pressNavToggle(renderer)
		expect(renderer.root.findByType(Camera).props.bearing).toBe(120)

		await pressNavToggle(renderer)

		expect(renderer.root.findByType(Camera).props.bearing).toBe(0)
		expect(mockKeepAwake.deactivate).toHaveBeenCalledTimes(1)
		expect(mockCompassHeading.stop).not.toHaveBeenCalled()
		// « Arrêter » leaves navigation but keeps the destination.
		expect(byTestId(renderer, 'destination-card-navigate')).toHaveLength(1)
		expect(byTestId(renderer, 'destination-card-open')).toHaveLength(1)
	})

	// A destination cleared mid-navigation (arrived, unassigned, ended)
	// drops the user back to the plain north-up, screen-unlocked map rather than
	// stranding them in a mode with nothing to navigate to.
	it('auto-exits Navigation mode when the assigned destination is cleared', async () => {
		const { renderer, queryClient } = await renderMapScreen(
			readingFixture({ heading: 120, speed: 5 }),
		)

		await pressNavToggle(renderer)
		expect(renderer.root.findByType(Camera).props.bearing).toBe(120)

		// Drop the assignment the way the server clearing it does. setQueryData
		// writes the cache synchronously, but react-query's notifyManager batches
		// the observer notification onto a later tick — a *synchronous* act won't
		// flush it, so the `useQuery` re-render (and the auto-exit effect it
		// triggers) can still be pending when the assertions run. That timing gap
		// is what flaked in CI. An async act with a macrotask turn drains the
		// scheduler so `myDestination` is deterministically null here.
		await act(async () => {
			queryClient.setQueryData(['destination'], null)
			await new Promise((resolve) => setTimeout(resolve, 0))
		})

		expect(byTestId(renderer, 'destination-card-stop')).toHaveLength(0)
		expect(renderer.root.findByType(Camera).props.bearing).toBe(0)
		expect(mockKeepAwake.deactivate).toHaveBeenCalledTimes(1)
	})
})
describe('MapScreen next-maneuver banner', () => {
	// A single upcoming right turn onto "Rue Test" at the route's end vertex, so
	// computeNextManeuver resolves it from a position at the route's start.
	const turnStep: RouteStep = {
		type: 1,
		instruction: 'Turn right onto Rue Test',
		name: 'Rue Test',
		distanceMeters: 100,
		wayPoints: [1, 1],
	}

	beforeEach(() => {
		mockData.destination = destinationFixture()
		mockData.poiAssignmentRoutes = [routeFixture({ steps: [turnStep] })]
	})

	function bannerTexts(renderer: TestRenderer.ReactTestRenderer): unknown[] {
		return renderer.root
			.findByProps({ testID: 'next-maneuver-banner' })
			.findAllByType(Text)
			.map((node) => node.props.children)
	}

	it('shows the upcoming maneuver, localized, only once navigating', async () => {
		const { renderer } = await renderMapScreen(readingFixture())

		// Not navigating yet: no banner even though the route carries steps.
		expect(renderer.root.findAllByProps({ testID: 'next-maneuver-banner' })).toHaveLength(0)

		await pressNavToggle(renderer)

		const texts = bannerTexts(renderer)
		expect(texts).toContain('Tournez à droite sur Rue Test')
		// ~1.1km from the route's start vertex to the turn at its end vertex.
		expect(texts.some((t) => typeof t === 'string' && /km|m$/.test(t))).toBe(true)
	})

	it('shows no banner for an ok route that carries no steps (nautical/aerial, ORS unavailable)', async () => {
		mockData.poiAssignmentRoutes = [routeFixture({ steps: [] })]
		const { renderer } = await renderMapScreen(readingFixture())

		await pressNavToggle(renderer)

		expect(renderer.root.findAllByProps({ testID: 'next-maneuver-banner' })).toHaveLength(0)
	})
})
describe('MapScreen dynamic route recalculation', () => {
	beforeEach(() => {
		mockData.destination = destinationFixture()
		mockData.poiAssignmentRoutes = [routeFixture()]
	})

	it('masks the already-travelled portion of the route once a position is known', async () => {
		// ~0.5km along the route from its start.
		const { renderer } = await renderMapScreen(readingFixture({ lat: DESTINATION_LAT + 0.005 }))

		const source = renderer.root.findByProps({ id: 'poi-assignment-route-source' })
		const geometry = source.props.data.features[0].geometry as GeoJSON.LineString
		expect(geometry.coordinates[0]?.[1]).toBeCloseTo(DESTINATION_LAT + 0.005, 3)
	})

	it('draws the full, untruncated route when no position is known yet', async () => {
		const { renderer } = await renderMapScreen(null)

		const source = renderer.root.findByProps({ id: 'poi-assignment-route-source' })
		const geometry = source.props.data.features[0].geometry as GeoJSON.LineString
		expect(geometry.coordinates).toEqual(routeFixture().geometry.coordinates)
	})
})
describe('MapScreen route computing loader', () => {
	beforeEach(() => {
		mockData.destination = destinationFixture()
	})

	it('shows the "Calcul de l\'itinéraire…" loader while the route is computing', async () => {
		mockData.poiAssignmentRoutes = [routeFixture({ status: 'computing' })]
		const { renderer } = await renderMapScreen(readingFixture())

		const pill = renderer.root.findByProps({ testID: 'route-computing-pill' })
		expect(pill).toBeDefined()
		expect(
			renderer.root.findAllByProps({ children: i18n.t('field.map.routeComputing') }).length,
		).toBeGreaterThan(0)
	})

	it('hides the loader once the route resolves to a terminal status', async () => {
		mockData.poiAssignmentRoutes = [routeFixture({ status: 'ok' })]
		const { renderer } = await renderMapScreen(readingFixture())

		expect(() => renderer.root.findByProps({ testID: 'route-computing-pill' })).toThrow()
	})

	it('does not show the loader when no destination is active, even if some other route is computing', async () => {
		mockData.destination = null
		mockData.poiAssignmentRoutes = [
			routeFixture({ status: 'computing', poiAssignmentId: 'someone-elses' }),
		]
		const { renderer } = await renderMapScreen(readingFixture())

		expect(() => renderer.root.findByProps({ testID: 'route-computing-pill' })).toThrow()
	})
})
describe('MapScreen route suggestion notice dismissal', () => {
	beforeEach(() => {
		mockData.destination = destinationFixture()
		mockData.poiAssignmentRoutes = [routeFixture()]
	})

	it('shows the notice with a close control while a route is drawn and nothing was dismissed', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await act(async () => {
			await Promise.resolve()
		})

		const notice = renderer.root.findByProps({ testID: 'route-suggestion-notice' })
		expect(notice).toBeDefined()
		expect(notice.findByType(TouchableOpacity)).toBeDefined()
	})

	it('hides the notice and persists the dismissal once its close control is pressed', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await act(async () => {
			await Promise.resolve()
		})

		await act(async () => {
			renderer.root
				.findByProps({ testID: 'route-suggestion-notice' })
				.findByType(TouchableOpacity)
				.props.onPress()
			await Promise.resolve()
		})

		expect(() => renderer.root.findByProps({ testID: 'route-suggestion-notice' })).toThrow()
		expect(mockedStorage.setItem).toHaveBeenCalledWith(
			'faufil-field-route-notice-dismissed',
			'true',
		)
	})

	it('never shows the notice once a prior dismissal is stored, even for a newly-drawn route', async () => {
		mockedStorage.getItem.mockResolvedValue('true')

		const { renderer } = await renderMapScreen(readingFixture())
		await act(async () => {
			await Promise.resolve()
		})

		expect(() => renderer.root.findByProps({ testID: 'route-suggestion-notice' })).toThrow()
	})
})
