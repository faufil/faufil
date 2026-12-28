import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { type ChosenPlace, useMapSearch } from './useMapSearchController'
import { chooseAndFly, flightStarted } from './useMapSearchController.test-harness'

// What each choice of the map search does to the rest of the screen.

const flyTo = jest.fn()
const setters = {
	setCameraFollowEnabled: jest.fn(),
	setSelectedPoiId: jest.fn(),
	setSheetVisible: jest.fn(),
	setSelectedAssetId: jest.fn(),
	setAssetSheetVisible: jest.fn(),
	setPoiFlow: jest.fn(),
}

const pont: ChosenPlace = {
	item: { name: 'Pont Lafayette', context: 'Lyon', lat: 45.76, lon: 4.85 },
	distanceMeters: 1100,
}

let latest!: ReturnType<typeof useMapSearch>
function Harness({ cameraFollowEnabled }: { cameraFollowEnabled: boolean }) {
	latest = useMapSearch({
		operationId: 'op-1',
		moyens: [
			{
				assetId: 'asset-1',
				assetName: 'Équipe Rhône',
				lat: 45.75,
				lon: 4.85,
				icon: 'Users',
				color: '#e0a800',
			},
		],
		poisWithCoords: [
			{ id: 'poi-1', name: 'Poste de secours', lat: 45.76, lon: 4.85, poiTypeId: 't1' },
		],
		poiTypeById: new Map([['t1', { icon: 'Cross' as const, color: '#22c55e' }]]),
		lastReading: null,
		offline: false,
		canCreatePoi: true,
		cameraRef: { current: { flyTo } as never },
		cameraFollowEnabled,
		flowPoiTypes: [
			{ id: 't1', name: 'Secours', color: '#22c55e', dangerous: false, icon: 'Cross' },
		],
		...setters,
	})
	return null
}

async function render(cameraFollowEnabled = true) {
	await act(() => {
		TestRenderer.create(createElement(Harness, { cameraFollowEnabled }))
	})
}

beforeEach(() => jest.clearAllMocks())
afterEach(flightStarted) // a choice left in flight would land after its test

describe('useMapSearch', () => {
	it('lists Moyens and POI with their icon and colour', async () => {
		await render()

		expect(latest.search.entities).toEqual([
			expect.objectContaining({ kind: 'moyen', id: 'asset-1', icon: 'Users', color: '#e0a800' }),
			expect.objectContaining({ kind: 'poi', id: 'poi-1', icon: 'Cross', color: '#22c55e' }),
		])
	})

	// Following, the flight waits for it to stop: useMapSearchController.follow.test.tsx.
	it('a POI opens its sheet and centres the map, and the search closes', async () => {
		await render(false)
		await act(() => latest.search.onOpen())

		await chooseAndFly(() => latest.search.onSelectEntity(latest.search.entities[1]))

		expect(setters.setSelectedPoiId).toHaveBeenCalledWith('poi-1')
		expect(setters.setSheetVisible).toHaveBeenCalledWith(true)
		expect(flyTo).toHaveBeenCalledWith({ center: [4.85, 45.76], zoom: 15 })
		expect(latest.search.open).toBe(false)
	})

	it('a Moyen opens its own sheet', async () => {
		await render()

		await act(() => latest.search.onSelectEntity(latest.search.entities[0]))

		expect(setters.setSelectedAssetId).toHaveBeenCalledWith('asset-1')
		expect(setters.setAssetSheetVisible).toHaveBeenCalledWith(true)
	})

	it('a place gets a marker; closing removes it and the camera follows again', async () => {
		await render(true)
		await act(() => latest.search.onOpen())

		await act(() => latest.search.onChoosePlace(pont))
		expect(latest.searchPlace).toEqual(pont.item)
		expect(setters.setCameraFollowEnabled).toHaveBeenLastCalledWith(false)

		await act(() => latest.search.onClose())
		expect(latest.searchPlace).toBeNull()
		expect(latest.search.open).toBe(false)
		expect(setters.setCameraFollowEnabled).toHaveBeenLastCalledWith(true)
	})

	it('closing leaves the camera alone if it was not following before', async () => {
		await render(false)

		await act(() => latest.search.onChoosePlace(pont))
		await act(() => latest.search.onClose())

		expect(setters.setCameraFollowEnabled).not.toHaveBeenCalledWith(true)
	})

	it('« Ajouter un POI ici » opens the choice of a Type, at the place and named after it', async () => {
		await render()
		await act(() => latest.search.onChoosePlace(pont))

		await act(() => latest.search.onAddPoiHere(pont.item))

		expect(setters.setPoiFlow).toHaveBeenCalledWith({
			step: 'choosing-type',
			showAllTypes: false,
			placeName: 'Pont Lafayette',
			position: { lat: 45.76, lon: 4.85 },
		})
		expect(latest.searchPlace).toBeNull()
		expect(latest.search.open).toBe(false)
	})
})
