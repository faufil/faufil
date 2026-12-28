import { createElement, useState } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { type ChosenPlace, useMapSearch } from './useMapSearchController'
import { chooseAndFly } from './useMapSearchController.test-harness'

// While the map followed the position, choosing a result opened its sheet but the
// map stayed put. The Camera still held the follow framing when the flight started.

const flyTo = jest.fn()
// Following or not at each flight.
let followAtFlight: boolean[] = []

const pont: ChosenPlace = {
	item: { name: 'Pont Lafayette', context: 'Lyon', lat: 45.76, lon: 4.85 },
	distanceMeters: 1100,
}

let latest!: ReturnType<typeof useMapSearch>
function Harness() {
	const [cameraFollowEnabled, setCameraFollowEnabled] = useState(true)
	flyTo.mockImplementation(() => followAtFlight.push(cameraFollowEnabled))
	latest = useMapSearch({
		operationId: 'op-1',
		moyens: [
			{ assetId: 'asset-1', assetName: 'VSAV', lat: 45.7, lon: 4.8, icon: 'Users', color: '#000' },
		],
		poisWithCoords: [{ id: 'poi-1', name: 'Citerne', lat: 45.8, lon: 4.9, poiTypeId: 't1' }],
		poiTypeById: new Map(),
		lastReading: null,
		offline: false,
		canCreatePoi: true,
		cameraRef: { current: { flyTo } as never },
		cameraFollowEnabled,
		setCameraFollowEnabled,
		setSelectedPoiId: jest.fn(),
		setSheetVisible: jest.fn(),
		setSelectedAssetId: jest.fn(),
		setAssetSheetVisible: jest.fn(),
		flowPoiTypes: [],
		setPoiFlow: jest.fn(),
	})
	return null
}

beforeEach(() => {
	flyTo.mockReset()
	followAtFlight = []
})

describe('useMapSearch while the map follows the position', () => {
	it('a place, a POI then a Moyen each move the map, once following is off', async () => {
		await act(() => void TestRenderer.create(createElement(Harness)))

		await chooseAndFly(() => latest.search.onChoosePlace(pont))
		await chooseAndFly(() => latest.search.onSelectEntity(latest.search.entities[1]))
		await chooseAndFly(() => latest.search.onSelectEntity(latest.search.entities[0]))

		expect(flyTo.mock.calls).toEqual([
			[{ center: [4.85, 45.76], zoom: 15 }],
			[{ center: [4.9, 45.8], zoom: 15 }],
			[{ center: [4.8, 45.7], zoom: 15 }],
		])
		expect(followAtFlight).toEqual([false, false, false])
	})

	it('choosing the same result twice flies twice', async () => {
		await act(() => void TestRenderer.create(createElement(Harness)))

		await chooseAndFly(() => latest.search.onSelectEntity(latest.search.entities[1]))
		await chooseAndFly(() => latest.search.onSelectEntity(latest.search.entities[1]))

		expect(flyTo).toHaveBeenCalledTimes(2)
	})
})
