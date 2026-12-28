import type { RouteStep } from '@faufil/domain'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import type { OutboxEntry } from '../lib/poi-outbox'
import { type TourData, projectTour } from '../lib/tour-projection'
import {
	DESTINATION_LAT,
	DESTINATION_LON,
	GeoJSONSource,
	destinationFixture,
	mockData,
	readingFixture,
	renderMapScreen,
	routeFixture,
} from './MapScreen.test-harness'

// Screen 10: navigating, off the route, without network.

const turnStep: RouteStep = {
	type: 1,
	instruction: 'Turn right onto Rue Test',
	name: 'Rue Test',
	distanceMeters: 100,
	wayPoints: [1, 1],
}
// ~300 m east of the route, which runs north from the destination's coordinates.
const OFF_ROUTE = readingFixture({ lat: DESTINATION_LAT + 0.005, lon: DESTINATION_LON + 0.00386 })

const byTestId = (renderer: TestRenderer.ReactTestRenderer, testID: string) =>
	renderer.root.findAll((node) => node.props.testID === testID)

async function navigate(renderer: TestRenderer.ReactTestRenderer) {
	const [button] = byTestId(renderer, 'destination-card-navigate').filter((n) => n.props.onPress)
	await act(() => button?.props.onPress())
}

// The trip's time left, as the card and the Tour sheet write it (« 4 min »).
const showsTime = (renderer: TestRenderer.ReactTestRenderer) =>
	/\d+\s?min/.test(JSON.stringify(renderer.toJSON()))

function deviationLine(renderer: TestRenderer.ReactTestRenderer) {
	const source = renderer.root
		.findAllByType(GeoJSONSource)
		.find((node) => node.props.id === 'route-deviation-source')
	return source?.props.data.features as unknown[]
}

// « Naviguer » without network toward a point the server found no path to: the Tournée's copy
// (head at `start`, then `poi-1` with an unreachable leg) and the gestures still queued.
function projectedNoPathRoute() {
	const now = new Date().toISOString()
	const head = { id: 'd-start', operationId: 'operation-1', poiId: 'start', assetId: 'asset-1' }
	const server = {
		tours: [
			{
				assetId: 'asset-1',
				head: { ...head, startedAt: now, createdAt: now, updatedAt: now },
				stops: [{ id: 's-1', operationId: 'operation-1', assetId: 'asset-1', poiId: 'poi-1' }],
				legs: [{ poiId: 'poi-1', status: 'unreachable', geometry: null, steps: [] }],
			},
		],
		destination: null,
		routes: [],
	} as unknown as TourData
	const point = (id: string, lat: number) => ({
		id,
		name: id,
		poiTypeId: 'poi-type-1',
		lat,
		lon: DESTINATION_LON,
	})
	const base = { operationId: 'operation-1', status: 'pending' as const, attempts: 0 }
	const entries: OutboxEntry[] = [
		{
			...base,
			id: 'arrive',
			createdAt: 1,
			kind: 'poi-mark-arrived',
			poiAssignmentId: 'd-start',
			detected: true,
		},
		{
			...base,
			id: 'poi-assignment-1',
			createdAt: 2,
			kind: 'tour-advance',
			assetId: 'asset-1',
			poiId: 'poi-1',
			fromDispatchId: 'd-start',
		},
	]
	const pois = new Map(
		[point('start', DESTINATION_LAT + 0.01), point('poi-1', DESTINATION_LAT)].map((p) => [p.id, p]),
	)
	const route = projectTour({ ...server, assetId: 'asset-1', pois, entries })?.routes?.[0]
	if (!route?.geometry) throw new Error('no projected straight line')
	return route
}

beforeEach(() => {
	mockData.destination = destinationFixture()
	mockData.poiAssignmentRoutes = [routeFixture({ steps: [turnStep] })]
})
afterEach(() => __resetLiaisonForTests())

describe('MapScreen off the route without network', () => {
	it('shows the amber banner, the dashed line to the route, and no instruction', async () => {
		recordTransport(false)
		const { renderer } = await renderMapScreen(OFF_ROUTE)
		await navigate(renderer)

		expect(byTestId(renderer, 'route-deviation-banner').length).toBeGreaterThan(0)
		expect(byTestId(renderer, 'next-maneuver-banner')).toHaveLength(0)
		expect(deviationLine(renderer)).toHaveLength(1)
		expect(showsTime(renderer)).toBe(false)
	})

	it('leaves it to the server with network: no banner, no line', async () => {
		const { renderer } = await renderMapScreen(OFF_ROUTE)
		await navigate(renderer)

		expect(byTestId(renderer, 'route-deviation-banner')).toHaveLength(0)
		expect(deviationLine(renderer)).toHaveLength(0)
		expect(showsTime(renderer)).toBe(true)
	})

	it('keeps the instructions on the route, without network', async () => {
		recordTransport(false)
		const { renderer } = await renderMapScreen(readingFixture())
		await navigate(renderer)

		expect(byTestId(renderer, 'route-deviation-banner')).toHaveLength(0)
		expect(byTestId(renderer, 'next-maneuver-banner').length).toBeGreaterThan(0)
	})

	it('reads no banner off the straight line toward a point without a path', async () => {
		mockData.poiAssignmentRoutes = [projectedNoPathRoute()] as typeof mockData.poiAssignmentRoutes
		recordTransport(false)
		const { renderer } = await renderMapScreen(OFF_ROUTE)
		await navigate(renderer)

		expect(byTestId(renderer, 'route-deviation-banner')).toHaveLength(0)
		expect(byTestId(renderer, 'next-maneuver-banner')).toHaveLength(0)
		expect(deviationLine(renderer)).toHaveLength(0)
		expect(showsTime(renderer)).toBe(false)
	})
})
