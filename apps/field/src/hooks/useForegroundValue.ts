import { useRef } from 'react'

import { useAppStateActive } from './useAppStateActive'

// `value` while the app is in the foreground; in the background, the last value
// seen in the foreground. A screen reads its live data through this so nothing it draws
// changes while nobody can see it (Android queues every update it cannot
// draw until the return). On the return the live value comes back on the first render.
export function useForegroundValue<T>(value: T): T {
	const active = useAppStateActive()
	const shown = useRef(value)
	if (active) shown.current = value
	return shown.current
}
