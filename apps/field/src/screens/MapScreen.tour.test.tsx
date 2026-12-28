import { act } from 'react-test-renderer'

import { signalArrival } from '../lib/arrival-signal'
import {
	destinationFixture,
	mockData,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'
import { ROLLING, byId, serverAnswers, setUpTourSuite, texts, tourOf } from './MapScreen.test-tour'

// The Tournée folded in a strip above the tabs. What follows an arrival (the
// next POI in the destination card's place) is in MapScreen.tour-next.test.tsx.
setUpTourSuite()

describe('MapScreen, la Tournée repliée', () => {
	it('folds the Tournée in a strip, « Tournée · 2 points », and keeps the destination card while rolling', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer } = await renderMapScreen(readingFixture())

		expect(texts(renderer)).toContain('Tournée|2 points')
		expect(texts(renderer)).not.toContain('Suivant')
		expect(byId(renderer, 'tour-sheet')).toHaveLength(0)
		await act(() => byId(renderer, 'tour-strip')[0]?.props.onPress())
		expect(byId(renderer, 'tour-sheet').length).toBeGreaterThan(0)
	})

	it("doesn't show another Moyen's Tournée, nor a lone Dépêche", async () => {
		mockData.tours = [tourOf(ROLLING, undefined, 'asset-other'), tourOf(ROLLING, [])]
		const { renderer } = await renderMapScreen(readingFixture())
		expect(byId(renderer, 'tour-strip')).toHaveLength(0)
	})

	it('says nothing on the map for the arrival of a lone Dépêche', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING, [])]
		const { renderer } = await renderMapScreen(readingFixture())

		await act(() => signalArrival({ poiAssignmentId: 'dispatch-1', poiName: 'Colis 1' }))

		expect(texts(renderer)).not.toContain('Arrivé à')
	})

	it('drops the card and the strip at the end of the Tournée', async () => {
		mockData.tours = [tourOf(ROLLING, [])]
		mockData.destination = destinationFixture()
		const { renderer, queryClient } = await renderMapScreen(readingFixture())

		await act(() => signalArrival({ poiAssignmentId: 'dispatch-1', poiName: 'Colis 1' }))
		mockData.destination = null
		mockData.tours = []
		await serverAnswers(queryClient)

		expect(byId(renderer, 'tour-strip')).toHaveLength(0)
		expect(byId(renderer, 'destination-card')).toHaveLength(0)
	})
})
