import { act } from 'react-test-renderer'

import {
	destinationFixture,
	mockData,
	mockUnassignFn,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'
import { ROLLING, byId, serverAnswers, setUpTourSuite, texts, tourOf } from './MapScreen.test-tour'

// « Retirer de ma tournée » on the POI in progress ends its Dépêche; the next POI then
// waits for « Naviguer » in the destination card's place.
setUpTourSuite()

describe('MapScreen, retirer le point actif de la Tournée', () => {
	it('ends the Dépêche, then offers the next POI with « Naviguer »', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer, queryClient } = await renderMapScreen(readingFixture())

		await act(() => byId(renderer, 'tour-strip')[0]?.props.onPress())
		expect(texts(renderer)).not.toContain('Retirer de ma tournée')
		await act(() => byId(renderer, 'tour-row-menu-head-poi-1')[0]?.props.onPress())
		await act(() => byId(renderer, 'tour-remove-head-poi-1')[0]?.props.onPress())
		expect(mockUnassignFn).toHaveBeenCalledTimes(1)
		expect(mockUnassignFn.mock.calls[0]?.[0]).toEqual({ id: 'dispatch-1' })

		// The server ends the Dépêche.
		mockData.destination = null
		mockData.tours = [tourOf(null)]
		await serverAnswers(queryClient)
		expect(byId(renderer, 'destination-card')).toHaveLength(0) // The open sheet frames the map
		await act(() => byId(renderer, 'tour-sheet-close')[0]?.props.onPress())

		expect(texts(renderer)).toContain('Suivant · ')
		expect(byId(renderer, 'destination-card-name')[0]?.props.children).toBe('Roselière nord')
		expect(byId(renderer, 'destination-card-navigate').length).toBeGreaterThan(0)
	})

	it('closes the sheet when no planned POI is left', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		await act(() => byId(renderer, 'tour-strip')[0]?.props.onPress())
		await act(() => byId(renderer, 'tour-row-menu-head-poi-1')[0]?.props.onPress())
		await act(() => byId(renderer, 'tour-remove-head-poi-1')[0]?.props.onPress())

		mockData.destination = null
		mockData.tours = [tourOf(null, [])]
		await serverAnswers(queryClient)

		expect(byId(renderer, 'tour-sheet')).toHaveLength(0)
		expect(byId(renderer, 'tour-strip')).toHaveLength(0)
	})
})
