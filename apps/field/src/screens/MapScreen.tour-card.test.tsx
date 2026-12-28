import { act } from 'react-test-renderer'

import { DestinationCard } from '../components/DestinationCard'
import {
	destinationFixture,
	mockData,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'
import { ROLLING, byId, serverAnswers, setUpTourSuite, tourOf } from './MapScreen.test-tour'

// The card shows the rank of its stop (planches 1 and 3), and the open sheet takes the
// map's cards and controls away so the whole Tournée is framed above it (planche 2).
setUpTourSuite()

type Renderer = Parameters<typeof byId>[0]
const cardRanks = (renderer: Renderer) =>
	renderer.root.findAllByType(DestinationCard).map((card) => card.props.rank ?? null)

describe('MapScreen, la carte et la feuille de la Tournée', () => {
	it('shows the rank of the trip in progress, then of the next POI', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		expect(cardRanks(renderer)).toEqual([1])
		expect(renderer.root.findAllByType(DestinationCard)[0]?.props.poiName).toBe('Poste de secours')

		mockData.destination = null
		mockData.tours = [tourOf(null)]
		await serverAnswers(queryClient)
		// The ended Dépêche has left the Tournée: the next POI is its first point now.
		expect(byId(renderer, 'destination-card-navigate').length).toBeGreaterThan(0)
		expect(cardRanks(renderer)).toEqual([1])
	})

	it('keeps the icon for a lone Dépêche', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING, [])]
		const { renderer } = await renderMapScreen(readingFixture())
		expect(cardRanks(renderer)).toEqual([null])
	})

	it('hides the card and the map controls while the sheet is open', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer } = await renderMapScreen(readingFixture())
		expect(byId(renderer, 'map-search-fab').length).toBeGreaterThan(0)

		await act(() => byId(renderer, 'tour-strip')[0]?.props.onPress())
		expect(byId(renderer, 'destination-card-open')).toHaveLength(0)
		expect(byId(renderer, 'map-search-fab')).toHaveLength(0)

		await act(() => byId(renderer, 'tour-sheet-close')[0]?.props.onPress())
		expect(byId(renderer, 'destination-card-open').length).toBeGreaterThan(0)
		expect(byId(renderer, 'map-search-fab').length).toBeGreaterThan(0)
	})
})
