import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { installFakeBackHandler } from '../test-utils/fake-back-handler'
import { useMapSearch } from './useMapSearchController'

// Android back closes the map search, like its back arrow, and goes no further.

const setCameraFollowEnabled = jest.fn()
let latest!: ReturnType<typeof useMapSearch>
function Harness() {
	latest = useMapSearch({
		operationId: 'op-1',
		moyens: [],
		poisWithCoords: [],
		poiTypeById: new Map(),
		lastReading: null,
		offline: false,
		canCreatePoi: true,
		cameraRef: { current: { flyTo: jest.fn() } as never },
		cameraFollowEnabled: true,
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

let renderer: TestRenderer.ReactTestRenderer | null = null
async function render() {
	await act(() => {
		renderer = TestRenderer.create(createElement(Harness))
	})
}

afterEach(async () => {
	await act(() => renderer?.unmount())
	renderer = null
	jest.restoreAllMocks()
})

describe('useMapSearch and Android back', () => {
	it('closes the open search and the place it shows, then lets Back through', async () => {
		const { pressBack } = installFakeBackHandler()
		await render()
		await act(() => latest.search.onOpen())
		await act(() =>
			latest.search.onChoosePlace({
				item: { name: 'Pont Lafayette', context: 'Lyon', lat: 45.76, lon: 4.85 },
				distanceMeters: 1100,
			}),
		)

		let handled = false
		await act(() => {
			handled = pressBack()
		})

		expect(handled).toBe(true)
		expect(latest.search.open).toBe(false)
		expect(latest.searchPlace).toBeNull()
		expect(setCameraFollowEnabled).toHaveBeenLastCalledWith(true)
		expect(pressBack()).toBe(false)
	})

	it('does not listen while the search is closed', async () => {
		const { pressBack } = installFakeBackHandler()
		await render()

		expect(pressBack()).toBe(false)
	})
})
