import { act } from 'react-test-renderer'

import { signalArrival } from '../lib/arrival-signal'
import { recordTransport } from '../lib/liaison-store'
import {
	destinationFixture,
	mockAdvanceTourFn,
	mockData,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'
import {
	ROLLING,
	byId,
	serverAnswers,
	setUpTourSuite,
	stopRow,
	texts,
	tourOf,
} from './MapScreen.test-tour'

// After an arrival on a Tournée: « Arrivé à … », then the next POI in the
// destination card's place, which waits for « Naviguer ».
setUpTourSuite()

describe('MapScreen, le POI suivant de la Tournée', () => {
	// The three doors (the phone's detection, « Je suis arrivé », the server's event) each call
	// `signalArrival`, as arrival-doors.test.tsx checks. Here all three fire for one arrival.
	it('after an arrival: « Arrivé à … » once, then the next POI, which waits for « Naviguer »', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer, queryClient } = await renderMapScreen(readingFixture())

		await act(() => {
			for (let door = 0; door < 3; door++) {
				signalArrival({ poiAssignmentId: 'dispatch-1', poiName: 'Colis 1' })
			}
		})
		// The server ends the Dépêche as it records the arrival.
		mockData.destination = null
		mockData.tours = [tourOf(null)]
		await serverAnswers(queryClient)

		const all = texts(renderer)
		expect(all.match(/Arrivé à Colis 1/g)).toHaveLength(1)
		expect(all).toContain('Suivant · ')
		expect(all).toContain('Roselière nord')
		// The strip counts what is left, the reached POI is done.
		expect(all).toContain('Tournée|1 point')
		expect(mockAdvanceTourFn).not.toHaveBeenCalled()

		await act(() => byId(renderer, 'destination-card-navigate')[0]?.props.onPress())
		expect(mockAdvanceTourFn).toHaveBeenCalledTimes(1)
		// Through the outbox: the future Dépêche's id, the POI, the Dépêche it leaves.
		expect(mockAdvanceTourFn.mock.calls[0]?.[0]).toMatchObject({
			assetId: 'asset-mine',
			id: expect.any(String),
			poiId: 'poi-2',
			fromDispatchId: 'dispatch-1',
			startedAt: expect.any(Date),
		})
	})

	it('keeps the destination card until the server has the arrival (tour.advance would refuse)', async () => {
		mockData.destination = destinationFixture()
		mockData.tours = [tourOf(ROLLING)]
		const { renderer } = await renderMapScreen(readingFixture())

		await act(() => signalArrival({ poiAssignmentId: 'dispatch-1', poiName: 'Colis 1' }))

		expect(texts(renderer)).toContain('Arrivé à Colis 1')
		expect(texts(renderer)).not.toContain('Suivant')
		expect(byId(renderer, 'destination-card-name')[0]?.props.children).toBe('Poste de secours')
	})

	it('still offers the next POI when its type is unknown to this phone', async () => {
		const [first] = mockData.pois
		if (!first) throw new Error('no POI')
		mockData.pois = [first, { ...first, id: 'poi-2', name: 'Roselière nord', poiTypeId: 'gone' }]
		mockData.tours = [tourOf(null)]
		const { renderer } = await renderMapScreen(readingFixture())

		expect(byId(renderer, 'destination-card-name')[0]?.props.children).toBe('Roselière nord')
	})

	it('updates the next POI card when the PC changes the Tournée', async () => {
		mockData.tours = [tourOf(null)]
		const { renderer, queryClient } = await renderMapScreen(readingFixture())
		expect(texts(renderer)).toContain('Roselière nord')

		mockData.tours = [tourOf(null, [stopRow('stop-3', 'poi-3', 1), stopRow('stop-1', 'poi-2', 2)])]
		await serverAnswers(queryClient)

		const card = byId(renderer, 'destination-card-name')[0]
		expect(card?.props.children).toBe('Héronnière')
	})

	it('makes « Naviguer » toward the next POI unavailable during a Pause', async () => {
		mockData.tours = [tourOf(null)]
		const { renderer } = await renderMapScreen(readingFixture(), null, null, true)

		const [navigate] = byId(renderer, 'destination-card-navigate')
		expect(navigate?.props.disabled).toBe(true)
		expect(navigate?.props.accessibilityHint).toContain('Indisponible pendant la Pause')
	})

	// « Naviguer » no longer needs the Liaison: it waits in the outbox.
	it('takes « Naviguer » without a Liaison, into the outbox, with no refusal', async () => {
		recordTransport(false)
		mockData.tours = [tourOf(null)]
		const { renderer } = await renderMapScreen(readingFixture())

		await act(() => byId(renderer, 'destination-card-navigate')[0]?.props.onPress())

		expect(texts(renderer)).not.toContain('Pas de liaison')
		expect(mockAdvanceTourFn).toHaveBeenCalledTimes(1)
		expect(mockAdvanceTourFn.mock.calls[0]?.[0]).toMatchObject({ poiId: 'poi-2' })
	})
})
