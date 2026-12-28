import { QueryClient } from '@tanstack/react-query'
import { Profiler, createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import type { LocationReading } from '../lib/location/types'
import {
	Camera,
	DESTINATION_LAT,
	DESTINATION_LON,
	GeoJSONSource,
	destinationFixture,
	mockCompassHeading,
	mockData,
	readingFixture,
	tree,
} from './MapScreen.test-harness'

// In the background nobody sees the map, and every update Android cannot draw
// piles up until the return. The compass stops, and the screen keeps the
// last reading it showed; the live readings still reach MainTabs' own hooks.

type CompassCallback = (reading: { heading: number; accuracy: number }) => void

let renderer: TestRenderer.ReactTestRenderer | null = null
let commits = 0

function render(queryClient: QueryClient, reading: LocationReading | null) {
	return createElement(
		Profiler,
		{
			id: 'map',
			onRender: () => {
				commits += 1
			},
		},
		tree(queryClient, reading),
	)
}

async function mount(reading: LocationReading) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } },
	})
	await act(() => {
		renderer = TestRenderer.create(render(queryClient, reading))
	})
	return queryClient
}

async function update(queryClient: QueryClient, reading: LocationReading) {
	await act(() => {
		renderer?.update(render(queryClient, reading))
	})
}

function root() {
	if (!renderer) throw new Error('not mounted')
	return renderer.root
}

async function startNavigation() {
	const [button] = root().findAll(
		(node) => node.props.testID === 'destination-card-navigate' && node.props.onPress,
		{ deep: false },
	)
	await act(() => {
		button.props.onPress()
	})
}

function firstCompassCallback(): CompassCallback {
	return mockCompassHeading.start.mock.calls[0][1] as CompassCallback
}

// What the native map receives: the camera's props and every source's data.
function mapInputs() {
	const { ref: _ref, ...camera } = root().findByType(Camera).props
	const sources = root()
		.findAllByType(GeoJSONSource)
		.map((source) => [source.props.id, source.props.data])
	return { camera, sources }
}

function movedReading(step: number): LocationReading {
	return readingFixture({
		lat: DESTINATION_LAT + step * 0.0001,
		lon: DESTINATION_LON + step * 0.0001,
		heading: (step * 7) % 360,
		speed: 0,
		capturedAt: new Date(Date.UTC(2026, 11, 24, 8, 0, step)),
	})
}

beforeEach(() => {
	commits = 0
	mockData.destination = destinationFixture()
})

afterEach(async () => {
	await act(() => {
		renderer?.unmount()
	})
	renderer = null
})

describe('MapScreen in the background', () => {
	it('stops the compass when the app leaves the foreground, and starts it again on return', async () => {
		const queryClient = await mount(readingFixture())
		expect(mockCompassHeading.start).toHaveBeenCalledTimes(1)

		mockData.appActive = false
		await update(queryClient, readingFixture())
		expect(mockCompassHeading.stop).toHaveBeenCalledTimes(1)

		mockData.appActive = true
		await update(queryClient, readingFixture())
		expect(mockCompassHeading.start).toHaveBeenCalledTimes(2)
	})

	it('does not render the screen again when a heading arrives in the background', async () => {
		const queryClient = await mount(readingFixture({ speed: 0 }))
		await startNavigation()
		const onCompassReading = firstCompassCallback()
		await act(() => {
			onCompassReading({ heading: 240, accuracy: 5 })
		})
		mockData.appActive = false
		await update(queryClient, readingFixture({ speed: 0 }))
		const before = mapInputs()
		const commitsBefore = commits

		for (let i = 0; i < 100; i += 1) {
			await act(() => {
				onCompassReading({ heading: (i * 3) % 360, accuracy: 5 })
			})
		}

		expect(commits).toBe(commitsBefore)
		expect(mapInputs()).toEqual(before)
	})

	it('leaves the camera and the map sources as they were through 100 GPS readings in the background', async () => {
		const queryClient = await mount(movedReading(0))
		await startNavigation()
		await act(() => {
			firstCompassCallback()({ heading: 240, accuracy: 5 })
		})
		const before = mapInputs()

		mockData.appActive = false
		for (let step = 1; step <= 100; step += 1) {
			await update(queryClient, movedReading(step))
		}

		expect(mapInputs()).toEqual(before)
	})

	it('shows the current position on the first render after the return', async () => {
		const queryClient = await mount(movedReading(0))
		await startNavigation()

		mockData.appActive = false
		for (let step = 1; step <= 5; step += 1) {
			await update(queryClient, movedReading(step))
		}
		mockData.appActive = true
		await update(queryClient, movedReading(5))

		const current = movedReading(5)
		expect(root().findByType(Camera).props.center).toEqual([current.lon, current.lat])
	})
})
