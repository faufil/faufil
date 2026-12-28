import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { __resetLiaisonForTests } from '../lib/liaison-store'
import {
	Camera,
	GeoJSONSource,
	mockCameraFlyTo,
	mockData,
	mockFitBounds,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'

// « Voir la zone »: the zone on the map, the sheet over it, and the view and follow
// given back on close (maquette 2615, 01 to 04 and 07).
const PERIMETER = { west: 4.5, south: 45.5, east: 4.51, north: 45.51 }

async function press(renderer: TestRenderer.ReactTestRenderer, ...testIDs: string[]) {
	for (const testID of testIDs) {
		await act(() => renderer.root.findByProps({ testID }).props.onPress())
	}
}

const has = (renderer: TestRenderer.ReactTestRenderer, testID: string) =>
	renderer.root.findAllByProps({ testID }).length > 0

const zoneSources = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root
		.findAllByType(GeoJSONSource)
		.map((source) => source.props.id as string)
		.filter((id) => id.startsWith('offline-zone'))

// The screen is 800 high, the map the top 700 (the tab bar and a banner under it).
async function layOutMap(renderer: TestRenderer.ReactTestRenderer) {
	const box = (height: number) => ({ nativeEvent: { layout: { y: 0, width: 400, height } } })
	const root = renderer.root.findByProps({ testID: 'map-screen-root' })
	await act(() => root.props.onLayout?.(box(800)))
	const map = renderer.root.findByProps({ testID: 'map-container' })
	await act(() => map.props.onLayout?.(box(700)))
}

// The sheet is measured once laid out; the zone is framed above it.
async function layOutSheet(renderer: TestRenderer.ReactTestRenderer) {
	await layOutMap(renderer)
	const layout = { nativeEvent: { layout: { height: 300 } } }
	const sheets = () => renderer.root.findAllByProps({ testID: 'map-sheet' })
	// Re-query each time: a layout re-renders the screen and can unmount the nodes found before.
	for (let i = 0; i < sheets().length; i++) {
		await act(() => sheets()[i]?.props.onLayout?.(layout))
	}
}

async function openZone(renderer: TestRenderer.ReactTestRenderer) {
	await press(renderer, 'map-settings-trigger', 'offline-map-show-zone')
	await layOutSheet(renderer)
}

async function pan(renderer: TestRenderer.ReactTestRenderer) {
	const map = renderer.root.findByProps({ testID: 'map-libre-map' })
	const event = { zoom: 12, center: [4.6, 45.6], bearing: 0, pitch: 0, userInteraction: true }
	await act(() => map.props.onRegionDidChange({ nativeEvent: event }))
}

const followCenter = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root.findByType(Camera).props.center

beforeEach(() => {
	mockData.operation = { ...mockData.operation, name: 'Veille', perimeter: PERIMETER }
})

afterEach(() => {
	__resetLiaisonForTests()
	jest.clearAllMocks()
})

describe('MapScreen « Voir la zone »', () => {
	it('trades « Affichage de la carte » for the zone, framed above its sheet', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		expect(zoneSources(renderer)).toEqual([])
		await openZone(renderer)

		expect(has(renderer, 'map-display-close')).toBe(false)
		expect(has(renderer, 'offline-zone-to-download')).toBe(true)
		expect(zoneSources(renderer)).toEqual([
			'offline-zone-veil',
			'offline-zone-missing',
			'offline-zone-perimeter',
			'offline-zone-frame',
		])
		expect(renderer.root.findByProps({ testID: 'offline-zone-tag' })).toBeTruthy()
		const [bounds, options] = mockFitBounds.mock.calls[0] ?? []
		expect(bounds).toEqual([4.5, 45.5, 4.51, 45.51])
		// The sheet reaches 100 below the map: only its other 200 hide the map, plus the gap.
		expect(options.padding.bottom).toBe(216)
	})

	it('keeps the map buttons and the search off the zone, the SOS row in place', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await openZone(renderer)
		expect(has(renderer, 'map-settings-trigger')).toBe(false)
		expect(has(renderer, 'map-add-poi')).toBe(false)
		expect(has(renderer, 'map-operation-name')).toBe(true)
	})

	it('stops following while open, and follows again on close when it did before', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		expect(followCenter(renderer)).toBeDefined()
		await openZone(renderer)
		expect(followCenter(renderer)).toBeUndefined()

		await press(renderer, 'offline-zone-close')
		expect(zoneSources(renderer)).toEqual([])
		expect(followCenter(renderer)).toBeDefined()
		expect(has(renderer, 'map-settings-trigger')).toBe(true)
	})

	it('gives back the view it had when the map was not following', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await pan(renderer)
		await openZone(renderer)
		await press(renderer, 'offline-zone-close')

		expect(followCenter(renderer)).toBeUndefined()
		expect(mockCameraFlyTo).toHaveBeenLastCalledWith(
			expect.objectContaining({ center: [4.85, 45.75], zoom: 13 }),
		)
	})

	it('back returns to « Affichage de la carte »', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await openZone(renderer)
		await press(renderer, 'offline-zone-back')
		expect(has(renderer, 'map-display-close')).toBe(true)
		expect(zoneSources(renderer)).toEqual([])
	})
})
