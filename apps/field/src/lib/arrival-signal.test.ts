import { resetArrivalSignalsForTests, signalArrival, subscribeArrivals } from './arrival-signal'
import { presentOwnPoiArrival, presentPoiArrival } from './notifications/poi-arrival'

afterEach(() => resetArrivalSignalsForTests())

// The three in-app doors meet in `poi-arrival.ts`: the phone's detection and the realtime event
// through `presentPoiArrival` (MainTabs wires the detection to the same `notify`), « Je suis
// arrivé » through `presentOwnPoiArrival`.
describe('the arrival doors', () => {
	const deps = (display: jest.Mock, appActive = true) => ({
		display,
		t: (key: string) => key,
		activeTab: 'Me' as const,
		appActive,
	})

	it('tells the map of an arrival, even one whose notification is suppressed', () => {
		const listener = jest.fn()
		subscribeArrivals(listener)
		const display = jest.fn(async () => {})

		presentPoiArrival({ poiAssignmentId: 'door-a', poiName: 'Colis 1' }, deps(display))

		expect(display).not.toHaveBeenCalled()
		expect(listener).toHaveBeenCalledWith({ poiAssignmentId: 'door-a', poiName: 'Colis 1' })
	})

	it('tells the map of « Je suis arrivé », and the event that follows notifies nobody', () => {
		const listener = jest.fn()
		subscribeArrivals(listener)
		const display = jest.fn(async () => {})

		presentOwnPoiArrival({ poiAssignmentId: 'door-b', poiName: 'Colis 2' })
		presentPoiArrival({ poiAssignmentId: 'door-b', poiName: 'Colis 2' }, deps(display, false))

		expect(listener).toHaveBeenCalledTimes(1)
		expect(listener).toHaveBeenCalledWith({ poiAssignmentId: 'door-b', poiName: 'Colis 2' })
		expect(display).not.toHaveBeenCalled()
	})
})

describe('signalArrival', () => {
	it('tells the listener once per arrival, whichever of the three doors comes first', () => {
		const listener = jest.fn()
		subscribeArrivals(listener)

		// The phone's detection, then « Je suis arrivé », then the server's realtime event.
		signalArrival({ poiAssignmentId: 'd1', poiName: 'Colis 1' })
		signalArrival({ poiAssignmentId: 'd1', poiName: 'Colis 1' })
		signalArrival({ poiAssignmentId: 'd1', poiName: 'Colis 1' })

		expect(listener).toHaveBeenCalledTimes(1)
		expect(listener).toHaveBeenCalledWith({ poiAssignmentId: 'd1', poiName: 'Colis 1' })
	})

	it('tells each new arrival', () => {
		const listener = jest.fn()
		subscribeArrivals(listener)
		signalArrival({ poiAssignmentId: 'd1', poiName: 'Colis 1' })
		signalArrival({ poiAssignmentId: 'd2', poiName: 'Colis 2' })
		expect(listener).toHaveBeenCalledTimes(2)
	})

	it('stops telling once unsubscribed', () => {
		const listener = jest.fn()
		const unsubscribe = subscribeArrivals(listener)
		unsubscribe()
		signalArrival({ poiAssignmentId: 'd1', poiName: 'Colis 1' })
		expect(listener).not.toHaveBeenCalled()
	})
})
