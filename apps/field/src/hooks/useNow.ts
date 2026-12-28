import { useState } from 'react'

import { useIntervalWhenActive } from './useIntervalWhenActive'

// The clock, re-read every `intervalMs` while the app is on screen: what « Dans N min » and
// « fin vers HH:MM » count from.
export function useNow(intervalMs = 15_000): number {
	const [now, setNow] = useState(() => Date.now())
	useIntervalWhenActive(() => setNow(Date.now()), intervalMs)
	return now
}
