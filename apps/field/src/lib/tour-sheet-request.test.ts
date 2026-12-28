import {
	requestTourSheet,
	subscribeTourSheetRequests,
	takeTourSheetRequest,
} from './tour-sheet-request'

// Moi asks the map to open its Tournée sheet.
describe('tour sheet request', () => {
	afterEach(() => {
		takeTourSheetRequest()
	})

	it('is taken once', () => {
		requestTourSheet()
		expect(takeTourSheetRequest()).toBe(true)
		expect(takeTourSheetRequest()).toBe(false)
	})

	it('tells a listening map, and stops after unsubscribing', () => {
		const listener = jest.fn()
		const unsubscribe = subscribeTourSheetRequests(listener)
		requestTourSheet()
		expect(listener).toHaveBeenCalledTimes(1)
		unsubscribe()
		requestTourSheet()
		expect(listener).toHaveBeenCalledTimes(1)
	})

	it('waits for a map that was not listening yet', () => {
		requestTourSheet()
		const listener = jest.fn()
		subscribeTourSheetRequests(listener)
		expect(listener).not.toHaveBeenCalled()
		expect(takeTourSheetRequest()).toBe(true)
	})
})
