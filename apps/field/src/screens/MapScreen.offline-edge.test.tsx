import { AccessibilityInfo } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import {
	__resetLiaisonForTests,
	recordRequestSucceeded,
	recordTransport,
} from '../lib/liaison-store'
import {
	Camera,
	GeoJSONSource,
	OPERATION_ID,
	destinationFixture,
	i18n,
	mockData,
	mockFitBounds,
	mockGetOperationPack,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'

// Without network and with a complete Pack, its limit on the usual map (maquette
// 2615, 05), and off it « Hors de la carte téléchargée » with a way back (06). The Pack is
// 1.6 × 2.2 km around the reading (4.85, 45.75); the map 400 × 700.
const PACK = { west: 4.84, south: 45.74, east: 4.86, north: 45.76 }

function pack(state: 'complete' | 'inactive' = 'complete') {
	return {
		id: 'pack-1',
		metadata: {
			operationId: OPERATION_ID,
			operationName: 'Veille',
			...PACK,
			downloadedAt: Date.UTC(2026, 11, 21),
			mapStyleId: 'streets',
		},
		status: () =>
			Promise.resolve({
				state,
				percentage: state === 'complete' ? 100 : 40,
				completedTileSize: 1,
				completedResourceSize: 1,
			}),
	}
}

const edgeSources = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root
		.findAllByType(GeoJSONSource)
		.filter((source) => (source.props.id as string).startsWith('offline-edge'))

const has = (renderer: TestRenderer.ReactTestRenderer, testID: string) =>
	renderer.root.findAllByProps({ testID }).length > 0

async function layOutMap(renderer: TestRenderer.ReactTestRenderer) {
	const box = (height: number) => ({ nativeEvent: { layout: { y: 0, width: 400, height } } })
	const root = renderer.root.findByProps({ testID: 'map-screen-root' })
	await act(() => root.props.onLayout?.(box(800)))
	const map = renderer.root.findByProps({ testID: 'map-container' })
	await act(() => map.props.onLayout?.(box(700)))
}

// A move that ends with the map centred there, at zoom 15 (1.7 m a pixel: 0.7 × 1.2 km).
async function moveTo(renderer: TestRenderer.ReactTestRenderer, lon: number, lat: number) {
	const map = renderer.root.findByProps({ testID: 'map-libre-map' })
	const event = { zoom: 15, center: [lon, lat], bearing: 0, pitch: 0, userInteraction: true }
	await act(() => map.props.onRegionDidChange({ nativeEvent: event }))
}

async function renderOffline(state?: 'complete' | 'inactive' | 'none', isPaused = false) {
	if (state !== 'none') mockGetOperationPack.mockImplementation(() => Promise.resolve(pack(state)))
	recordTransport(false)
	const { renderer } = await renderMapScreen(readingFixture(), null, null, isPaused)
	// The Pack, then its status, arrive after the first render.
	for (let i = 0; i < 3; i++) await act(async () => {})
	await layOutMap(renderer)
	return renderer
}

beforeEach(() => {
	mockData.operation = { ...mockData.operation, name: 'Veille', perimeter: PACK }
})

afterEach(() => {
	__resetLiaisonForTests()
	jest.clearAllMocks()
})

describe('MapScreen, limit of the offline map', () => {
	it('draws nothing with network, even with a complete Pack', async () => {
		mockGetOperationPack.mockImplementation(() => Promise.resolve(pack()))
		const { renderer } = await renderMapScreen(readingFixture())
		expect(edgeSources(renderer)).toEqual([])
	})

	it('draws nothing without a Pack, or with an incomplete one', async () => {
		expect(edgeSources(await renderOffline('none'))).toEqual([])
		expect(edgeSources(await renderOffline('inactive'))).toEqual([])
	})

	it('draws the Pack’s limit and darkens outside it, offline with a complete Pack', async () => {
		const renderer = await renderOffline()
		const sources = edgeSources(renderer)
		expect(sources.map((source) => source.props.id)).toEqual([
			'offline-edge-veil',
			'offline-edge-frame',
		])
		const frame = sources[1]?.props.data.features[0].geometry.coordinates[0]
		expect(frame[0]).toEqual([PACK.west, PACK.south])
		expect(frame[2]).toEqual([PACK.east, PACK.north])
	})

	it('keeps the Pack’s limit when the Périmètre has changed since', async () => {
		mockData.operation = {
			...mockData.operation,
			perimeter: { west: 4.8, south: 45.7, east: 4.9, north: 45.8 },
		}
		const renderer = await renderOffline()
		const frame = edgeSources(renderer)[1]?.props.data.features[0].geometry.coordinates[0]
		expect(frame[2]).toEqual([PACK.east, PACK.north])
	})

	it('takes the limit away when the network comes back', async () => {
		const renderer = await renderOffline()
		expect(edgeSources(renderer)).toHaveLength(2)
		// The Liaison is back once the transport is and a request goes through.
		await act(() => {
			recordTransport(true)
			recordRequestSucceeded()
		})
		expect(edgeSources(renderer)).toEqual([])
	})

	it('names the limit near the line only while the line is on screen', async () => {
		const renderer = await renderOffline()
		await moveTo(renderer, 4.85, 45.75)
		expect(has(renderer, 'offline-edge-label')).toBe(false)
		await moveTo(renderer, 4.858, 45.75)
		expect(has(renderer, 'offline-edge-label')).toBe(true)
		expect(has(renderer, 'offline-edge-outside')).toBe(false)
	})

	it('off the zone, says so and offers the way back with its distance', async () => {
		const renderer = await renderOffline()
		await moveTo(renderer, 4.9, 45.75)
		expect(has(renderer, 'offline-edge-outside')).toBe(true)
		const button = renderer.root.findByProps({ testID: 'offline-edge-go-to-zone' })
		// 0.04° of longitude at 45.75° is 3.1 km; the zone lies to the left.
		expect(button.props.accessibilityLabel).toBe(
			i18n.t('field.map.offline.zone.goToLabel', { distance: '3,1 km' }),
		)
		const arrow = renderer.root.findByProps({ testID: 'offline-edge-arrow' })
		expect(arrow.props.style.transform).toEqual([{ rotate: '270deg' }])
	})

	it('frames the zone without a sheet, and stops following the position', async () => {
		const renderer = await renderOffline()
		await moveTo(renderer, 4.9, 45.75)
		await act(() =>
			renderer.root.findByProps({ testID: 'offline-edge-go-to-zone' }).props.onPress(),
		)
		expect(renderer.root.findByType(Camera).props.center).toBeUndefined()
		expect(mockFitBounds).toHaveBeenCalledTimes(1)
		expect(mockFitBounds.mock.calls[0]?.[0]).toEqual([PACK.west, PACK.south, PACK.east, PACK.north])
		expect(has(renderer, 'offline-zone-close')).toBe(false)
	})

	it('has the screen reader say it once', async () => {
		const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
		const renderer = await renderOffline()
		await moveTo(renderer, 4.9, 45.75)
		await moveTo(renderer, 4.95, 45.75)
		const said = announce.mock.calls.filter(
			([message]) => message === i18n.t('field.map.offline.zone.outside'),
		)
		expect(said).toHaveLength(1)
	})

	it('while navigating, keeps the limit and hides the message and its button', async () => {
		mockData.destination = destinationFixture()
		const renderer = await renderOffline()
		const [navigate] = renderer.root.findAll(
			(node) => node.props.testID === 'destination-card-navigate' && node.props.onPress,
			{ deep: false },
		)
		await act(() => navigate?.props.onPress())
		await moveTo(renderer, 4.9, 45.75)
		expect(edgeSources(renderer)).toHaveLength(2)
		expect(has(renderer, 'offline-edge-outside')).toBe(false)
	})

	it('stacks the message and its button with the passing messages, not on them', async () => {
		const renderer = await renderOffline('complete', true)
		await moveTo(renderer, 4.9, 45.75)
		const column = renderer.root.findByProps({ testID: 'map-messages' })
		const inColumn = (testID: string) => column.findAllByProps({ testID }).length > 0
		const paused = column.findAll(
			(node) => node.props.children === i18n.t('field.map.locatingPaused'),
		)
		expect(paused.length).toBeGreaterThan(0)
		expect(inColumn('offline-edge-outside')).toBe(true)
		// One column places them all: the block takes no position of its own.
		const block = renderer.root.findByProps({ testID: 'offline-edge-outside' })
		expect(block.props.style.position).toBeUndefined()
	})
})
