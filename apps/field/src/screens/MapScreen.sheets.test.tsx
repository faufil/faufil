import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import {
	Camera,
	destinationFixture,
	i18n,
	mockCreatePoiFn,
	mockData,
	mockPoiDestinationSheet,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'
import { tapPoiMarker } from './MapScreen.test-poi-tap'

describe('MapScreen POI sheet', () => {
	it('centers the Camera on locatedPoi (from AssetScreen) over lastReading', async () => {
		const { renderer } = await renderMapScreen(readingFixture(), null, {
			id: 'poi-1',
			lat: 46.5,
			lon: 5.6,
		})

		const camera = renderer.root.findByType(Camera)
		expect(camera.props.center).toEqual([5.6, 46.5])
		expect(camera.props.zoom).toBe(15)
	})

	// The trip sheet's « Naviguer » starts navigation and gets out of the way.
	it('starts navigation and closes the sheet from the trip sheet', async () => {
		mockData.destination = destinationFixture()
		const { renderer } = await renderMapScreen(readingFixture())

		await tapPoiMarker(renderer)
		const lastProps = mockPoiDestinationSheet.mock.calls.at(-1)?.[0] as { onNavigate: () => void }
		await act(() => {
			lastProps.onNavigate()
		})

		expect(renderer.root.findByType(Camera).props.pitch).toBeGreaterThan(0)
		expect(mockPoiDestinationSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ visible: false }),
		)
	})

	it('hands the sheet the trip in progress, to ask before « Y aller » abandons it', async () => {
		mockData.destination = destinationFixture()
		const { renderer } = await renderMapScreen(readingFixture())

		await tapPoiMarker(renderer)

		expect(mockPoiDestinationSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({
				currentTrip: expect.objectContaining({ poiName: mockData.destination?.poiName }),
			}),
		)
	})
})
describe('MapScreen self-assign gating', () => {
	it('passes selfAssign with the current Asset id for an Admin/Éditeur, regardless of the toggle', async () => {
		mockData.myRole = 'ADMIN'
		mockData.operation = { fieldPoiSelfAssignmentEnabled: false }
		mockData.myCurrentAssignment = { assetId: 'asset-mine' }
		const { renderer } = await renderMapScreen(readingFixture())

		await tapPoiMarker(renderer)

		expect(mockPoiDestinationSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ selfAssign: { assetId: 'asset-mine' } }),
		)
	})

	it('passes selfAssign for a Member when fieldPoiSelfAssignmentEnabled is on', async () => {
		mockData.myRole = 'MEMBER'
		mockData.operation = { fieldPoiSelfAssignmentEnabled: true }
		mockData.myCurrentAssignment = { assetId: 'asset-mine' }
		const { renderer } = await renderMapScreen(readingFixture())

		await tapPoiMarker(renderer)

		expect(mockPoiDestinationSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ selfAssign: { assetId: 'asset-mine' } }),
		)
	})

	it('passes selfAssign=null for a Member when fieldPoiSelfAssignmentEnabled is off', async () => {
		mockData.myRole = 'MEMBER'
		mockData.operation = { fieldPoiSelfAssignmentEnabled: false }
		const { renderer } = await renderMapScreen(readingFixture())

		await tapPoiMarker(renderer)

		expect(mockPoiDestinationSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ selfAssign: null }),
		)
	})

	it('passes selfAssign=null for an Observateur regardless of the toggle', async () => {
		mockData.myRole = 'OBSERVER'
		mockData.operation = { fieldPoiSelfAssignmentEnabled: true }
		const { renderer } = await renderMapScreen(readingFixture())

		await tapPoiMarker(renderer)

		expect(mockPoiDestinationSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ selfAssign: null }),
		)
	})

	it('passes selfAssign=null when the caller has no current Asset, even for a Member with the toggle on', async () => {
		mockData.myRole = 'MEMBER'
		mockData.operation = { fieldPoiSelfAssignmentEnabled: true }
		mockData.myCurrentAssignment = null
		const { renderer } = await renderMapScreen(readingFixture())

		await tapPoiMarker(renderer)

		expect(mockPoiDestinationSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ selfAssign: null }),
		)
	})
})
describe('MapScreen field POI creation', () => {
	function findCreatePoiFab(renderer: TestRenderer.ReactTestRenderer) {
		return renderer.root.findByProps({ accessibilityLabel: i18n.t('field.map.createPoi') })
	}

	it('shows the create-POI FAB for an Admin/Éditeur regardless of fieldPoiCreationEnabled', async () => {
		mockData.myRole = 'ADMIN'
		mockData.operation = { fieldPoiCreationEnabled: false }
		const { renderer } = await renderMapScreen(readingFixture())

		expect(findCreatePoiFab(renderer)).toBeDefined()
	})

	it('shows the create-POI FAB for a Member when fieldPoiCreationEnabled is on', async () => {
		mockData.myRole = 'MEMBER'
		mockData.operation = { fieldPoiCreationEnabled: true }
		const { renderer } = await renderMapScreen(readingFixture())

		expect(findCreatePoiFab(renderer)).toBeDefined()
	})

	it('hides the create-POI FAB for a Member when fieldPoiCreationEnabled is off', async () => {
		mockData.myRole = 'MEMBER'
		mockData.operation = { fieldPoiCreationEnabled: false }
		const { renderer } = await renderMapScreen(readingFixture())

		expect(() => findCreatePoiFab(renderer)).toThrow()
	})

	it('hides the create-POI FAB for an Observateur regardless of the toggle', async () => {
		mockData.myRole = 'OBSERVER'
		mockData.operation = { fieldPoiCreationEnabled: true }
		const { renderer } = await renderMapScreen(readingFixture())

		expect(() => findCreatePoiFab(renderer)).toThrow()
	})

	// The long press used to create a POI outright, with a generic name and
	// whichever type came first. It now does nothing at all.
	it('no longer creates anything on a map long-press', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		const map = renderer.root.findByProps({ testID: 'map-libre-map' })

		expect(map.props.onLongPress).toBeUndefined()
		await act(() => {
			findCreatePoiFab(renderer).props.onPress()
		})
		expect(mockCreatePoiFn).not.toHaveBeenCalled()
	})

	// Parity: the server has always allowed an ACTEUR; the client tested only
	// MEMBER, so an authorized user never saw the button.
	it('shows the add button to an Acteur when the Operation allows field creation', async () => {
		mockData.myRole = 'ACTEUR'
		mockData.operation = { fieldPoiCreationEnabled: true }
		const { renderer } = await renderMapScreen(readingFixture())

		expect(() => findCreatePoiFab(renderer)).not.toThrow()
	})

	it('hides it from an Acteur when the Operation does not allow it', async () => {
		mockData.myRole = 'ACTEUR'
		mockData.operation = { fieldPoiCreationEnabled: false }
		const { renderer } = await renderMapScreen(readingFixture())

		expect(() => findCreatePoiFab(renderer)).toThrow()
	})
})
