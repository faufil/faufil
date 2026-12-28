import { act } from 'react-test-renderer'

import { FLIGHT_AFTER_UNFOLLOW_MS } from '../lib/flight-after-unfollow'

// The flight starts from a later task than the commit that stops following.
export const flightStarted = () =>
	act(() => new Promise<void>((resolve) => setTimeout(resolve, FLIGHT_AFTER_UNFOLLOW_MS)))

// A choice of the map search, then the flight it starts.
export async function chooseAndFly(choose: () => void) {
	await act(() => {
		choose()
	})
	await flightStarted()
}
