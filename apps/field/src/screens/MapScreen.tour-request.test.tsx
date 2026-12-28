import { act } from 'react-test-renderer'

import { requestTourSheet } from '../lib/tour-sheet-request'
import {
	destinationFixture,
	mockData,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'
import { ROLLING, byId, setUpTourSuite, tourOf } from './MapScreen.test-tour'

// Moi's « Ensuite : … » line opens the map with its Tournée sheet.
setUpTourSuite()

describe('MapScreen, the Tournée sheet asked for by Moi', () => {
	it('opens the sheet when asked while the map is on screen', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer } = await renderMapScreen(readingFixture())
		expect(byId(renderer, 'tour-sheet')).toHaveLength(0)

		await act(() => requestTourSheet())

		expect(byId(renderer, 'tour-sheet').length).toBeGreaterThan(0)
	})

	it('opens the sheet when the map mounts after the request', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		requestTourSheet()
		const { renderer } = await renderMapScreen(readingFixture())

		expect(byId(renderer, 'tour-sheet').length).toBeGreaterThan(0)
	})
})
