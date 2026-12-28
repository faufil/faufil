import type { OfflinePackErrorListener as PackErrorListener } from '@maplibre/maplibre-react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../lib/liaison-store'
import {
	OPERATION_ID,
	mockData,
	mockDownloadOperationPack,
	mockGetOperationPack,
	mockedStorage,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'

// « Plan IGN » on the map and in the Carte hors ligne. The harness profile's API
// serves both variants of the style.
const IGN_PLAN_URL = 'https://api.faufil.app/map-styles/ign-plan.json'
const IGN_PLAN_OFFLINE_URL = 'https://api.faufil.app/map-styles/ign-plan-offline.json'
const PERIMETER = { west: 4.5, south: 45.5, east: 4.51, north: 45.51 }
// About a region (5° by 4°): over the 20 000 tiles allowed for « Plan IGN ».
const REGION = { west: 2, south: 43, east: 7, north: 47 }

function drawnStyle(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findByProps({ testID: 'map-libre-map' }).props.mapStyle
}

async function press(renderer: TestRenderer.ReactTestRenderer, ...testIDs: string[]) {
	for (const testID of testIDs) {
		await act(() => renderer.root.findByProps({ testID }).props.onPress())
	}
}

function completePack() {
	return {
		id: 'pack-1',
		metadata: {
			operationId: OPERATION_ID,
			operationName: 'Exercice Alpha',
			...PERIMETER,
			downloadedAt: Date.UTC(2026, 11, 21),
			mapStyleId: 'ign-plan',
		},
		status: () =>
			Promise.resolve({
				state: 'complete',
				percentage: 100,
				completedTileSize: 1,
				completedResourceSize: 58_000_000,
			}),
	}
}

afterEach(() => {
	__resetLiaisonForTests()
})

describe('MapScreen, Plan IGN hors ligne', () => {
	it('draws the vector Plan IGN served by the API', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'ign-plan')
		const { renderer } = await renderMapScreen(readingFixture())
		expect(drawnStyle(renderer)).toBe(IGN_PLAN_URL)
	})

	it('downloads the zoom-14 variant of Plan IGN for the Périmètre', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'ign-plan')
		mockData.operation = { ...mockData.operation, name: 'Exercice Alpha', perimeter: PERIMETER }
		const { renderer } = await renderMapScreen(readingFixture())
		await press(renderer, 'map-settings-trigger')
		expect(renderer.root.findAllByProps({ testID: 'offline-map-to-download' })).not.toHaveLength(0)
		await press(renderer, 'offline-map-show-zone', 'offline-map-download')

		expect(mockDownloadOperationPack.mock.calls[0]?.[0]).toMatchObject({
			mapStyleId: 'ign-plan',
			packableStyleUrl: IGN_PLAN_OFFLINE_URL,
		})
	})

	it('offline, draws the packed Plan IGN variant', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'satellite')
		mockData.operation = { ...mockData.operation, perimeter: PERIMETER }
		mockGetOperationPack.mockImplementation(() => Promise.resolve(completePack()))
		recordTransport(false)
		const { renderer } = await renderMapScreen(readingFixture())
		expect(drawnStyle(renderer)).toBe(IGN_PLAN_OFFLINE_URL)
	})

	it('online, keeps the full Plan IGN even with a Plan IGN pack', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'ign-plan')
		mockData.operation = { ...mockData.operation, perimeter: PERIMETER }
		mockGetOperationPack.mockImplementation(() => Promise.resolve(completePack()))
		const { renderer } = await renderMapScreen(readingFixture())
		expect(drawnStyle(renderer)).toBe(IGN_PLAN_URL)
	})

	it('downloads nothing over 20 000 tiles', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'ign-plan')
		mockData.operation = { ...mockData.operation, perimeter: REGION }
		const { renderer } = await renderMapScreen(readingFixture())
		await press(renderer, 'map-settings-trigger')

		expect(renderer.root.findAllByProps({ testID: 'offline-map-too-large' })).not.toHaveLength(0)
		await press(renderer, 'offline-map-show-zone')
		expect(renderer.root.findByProps({ testID: 'offline-map-choose-basemap' })).toBeTruthy()
		expect(renderer.root.findAllByProps({ testID: 'offline-map-download' })).toHaveLength(0)
		expect(mockDownloadOperationPack).not.toHaveBeenCalled()
	})

	it('never restarts a download by itself after an error, a 429 included', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'ign-plan')
		mockData.operation = { ...mockData.operation, perimeter: PERIMETER }
		const pack = {
			...completePack(),
			status: () =>
				Promise.resolve({
					state: 'active',
					percentage: 10,
					completedTileSize: 1,
					completedResourceSize: 1,
				}),
			pause: jest.fn(() => Promise.resolve()),
			resume: jest.fn(() => Promise.resolve()),
		}
		mockDownloadOperationPack.mockImplementation(() => Promise.resolve(pack))
		const { renderer } = await renderMapScreen(readingFixture())
		await press(renderer, 'map-settings-trigger', 'offline-map-show-zone', 'offline-map-download')

		await act(async () => {
			const onError = mockDownloadOperationPack.mock.calls[0]?.[2] as PackErrorListener
			onError(pack as never, { id: 'pack-1', message: 'HTTP status code 429' })
		})
		await act(() => new Promise((resolve) => setTimeout(resolve, 50)))

		expect(renderer.root.findAllByProps({ testID: 'offline-zone-interrupted' })).not.toHaveLength(0)
		expect(mockDownloadOperationPack).toHaveBeenCalledTimes(1)
		expect(pack.resume).not.toHaveBeenCalled()
	})
})
