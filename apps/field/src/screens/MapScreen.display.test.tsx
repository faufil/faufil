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

const SOBRE_URL = 'https://tiles.openfreemap.org/styles/positron'
const RUES_URL = 'https://tiles.openfreemap.org/styles/liberty'
const PERIMETER = { west: 4.5, south: 45.5, east: 4.51, north: 45.51 }

function drawnStyle(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findByProps({ testID: 'map-libre-map' }).props.mapStyle
}

async function press(renderer: TestRenderer.ReactTestRenderer, ...testIDs: string[]) {
	for (const testID of testIDs) {
		await act(() => renderer.root.findByProps({ testID }).props.onPress())
	}
}

function completePack(mapStyleId: string) {
	return {
		id: 'pack-1',
		metadata: {
			operationId: OPERATION_ID,
			operationName: 'Exercice Alpha',
			...PERIMETER,
			downloadedAt: Date.UTC(2026, 11, 21),
			mapStyleId,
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

describe('MapScreen « Affichage de la carte »', () => {
	it('applies a basemap as soon as it is chosen, and keeps it on the device', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		expect(drawnStyle(renderer)).toBe(SOBRE_URL)

		await press(renderer, 'map-settings-trigger', 'map-display-basemap-streets')

		expect(drawnStyle(renderer)).toBe(RUES_URL)
		expect(mockedStorage.setItem).toHaveBeenCalledWith('faufil-field-map-style', 'streets')
		const streets = renderer.root.findByProps({ testID: 'map-display-basemap-streets' })
		expect(streets.props.accessibilityState).toEqual({ selected: true, disabled: false })
	})

	it('reopens on the stored basemap after a restart', async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'satellite')
		const { renderer } = await renderMapScreen(readingFixture())
		expect(drawnStyle(renderer)).toMatchObject({ sources: { 'esri-world-imagery': {} } })
	})

	it("offline, draws the offline map's basemap and greys out the others", async () => {
		await mockedStorage.setItem('faufil-field-map-style', 'satellite')
		mockData.operation = { ...mockData.operation, perimeter: PERIMETER }
		mockGetOperationPack.mockImplementation(() => Promise.resolve(completePack('streets')))
		recordTransport(false)
		const { renderer } = await renderMapScreen(readingFixture())

		expect(drawnStyle(renderer)).toBe(RUES_URL)
		await press(renderer, 'map-settings-trigger')
		const satellite = renderer.root.findByProps({ testID: 'map-display-basemap-satellite' })
		expect(satellite.props.disabled).toBe(true)
		expect(renderer.root.findAllByProps({ testID: 'map-display-offline' })).not.toHaveLength(0)
		expect(renderer.root.findAllByProps({ testID: 'offline-map-ready' })).not.toHaveLength(0)
		// The stored choice is left alone and comes back with the network.
		expect(mockedStorage.setItem).not.toHaveBeenCalledWith('faufil-field-map-style', 'streets')
	})

	it('downloads the chosen basemap for the Périmètre', async () => {
		mockData.operation = { ...mockData.operation, name: 'Exercice Alpha', perimeter: PERIMETER }
		const { renderer } = await renderMapScreen(readingFixture())
		await press(renderer, 'map-settings-trigger', 'offline-map-show-zone', 'offline-map-download')

		expect(mockDownloadOperationPack.mock.calls[0]?.[0]).toEqual({
			operationId: OPERATION_ID,
			operationName: 'Exercice Alpha',
			perimeter: PERIMETER,
			mapStyleId: 'positron',
			packableStyleUrl: SOBRE_URL,
		})
	})
})
