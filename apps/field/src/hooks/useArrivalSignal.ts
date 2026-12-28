import { useEffect, useRef } from 'react'

import { type ArrivalSignal, subscribeArrivals } from '../lib/arrival-signal'

// Listens to `signalArrival`, whichever door the arrival came through.
export function useArrivalSignal(listener: (arrival: ArrivalSignal) => void): void {
	const listenerRef = useRef(listener)
	listenerRef.current = listener
	useEffect(() => subscribeArrivals((arrival) => listenerRef.current(arrival)), [])
}
