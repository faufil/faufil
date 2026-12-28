import { act } from 'react-test-renderer'

import { signalArrival } from '../lib/arrival-signal'

import {
	destinationFixture,
	mockData,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'
import { ROLLING, byId, serverAnswers, setUpTourSuite, tourOf } from './MapScreen.test-tour'

// Navigation on at the arrival resumes toward the Tournée's next
// destination, whether « Naviguer » or the server's own passage set it.
setUpTourSuite()

describe('MapScreen, la navigation reprend vers le POI suivant', () => {
	it('resumes navigation toward the next POI when it was on at the arrival', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		await act(() => byId(renderer, 'destination-card-navigate')[0]?.props.onPress())
		expect(byId(renderer, 'destination-card-stop')).not.toHaveLength(0)

		await act(() =>
			signalArrival({ poiAssignmentId: 'poi-assignment-1', poiName: 'Poste de secours' }),
		)
		mockData.destination = null
		mockData.tours = [tourOf(null)]
		await serverAnswers(queryClient)
		expect(byId(renderer, 'destination-card-stop')).toHaveLength(0)

		mockData.destination = { ...destinationFixture(), id: 'dispatch-2', poiId: 'poi-2' }
		mockData.tours = [tourOf({ id: 'dispatch-2', poiId: 'poi-2', arrivedAt: null }, [])]
		await serverAnswers(queryClient)
		expect(byId(renderer, 'destination-card-stop')).not.toHaveLength(0)
	})

	it('does not start navigating toward a later Dépêche after a lone Dépêche ended', async () => {
		mockData.destination = destinationFixture()
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		await act(() => byId(renderer, 'destination-card-navigate')[0]?.props.onPress())

		await act(() =>
			signalArrival({ poiAssignmentId: 'poi-assignment-1', poiName: 'Poste de secours' }),
		)
		mockData.destination = null
		await serverAnswers(queryClient)
		mockData.destination = { ...destinationFixture(), id: 'dispatch-2' }
		await serverAnswers(queryClient)

		expect(byId(renderer, 'destination-card-navigate')).not.toHaveLength(0)
		expect(byId(renderer, 'destination-card-stop')).toHaveLength(0)
	})

	it('does not resume after a recall, even with POIs still planned', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		await act(() => byId(renderer, 'destination-card-navigate')[0]?.props.onPress())

		mockData.destination = null
		mockData.tours = [tourOf(null)]
		await serverAnswers(queryClient)
		mockData.destination = { ...destinationFixture(), id: 'dispatch-2', poiId: 'poi-2' }
		mockData.tours = [tourOf({ id: 'dispatch-2', poiId: 'poi-2', arrivedAt: null }, [])]
		await serverAnswers(queryClient)

		expect(byId(renderer, 'destination-card-stop')).toHaveLength(0)
	})
})
