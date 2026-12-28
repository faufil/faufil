import { useCallback, useEffect, useState } from 'react'

import { type CriticalAlertState, getCriticalAlertState } from '../lib/notifications'
import { useAppStateActive } from './useAppStateActive'

// Whether this device can ring through silent mode and sleep. Re-read
// whenever the app comes back to the foreground: the grant lives in the system settings, so
// the user changes it while the app is in the background.
export function useCriticalAlertState(): { state: CriticalAlertState | null; refresh: () => void } {
	const [state, setState] = useState<CriticalAlertState | null>(null)
	const active = useAppStateActive()
	const refresh = useCallback(() => {
		void getCriticalAlertState().then(setState)
	}, [])
	// biome-ignore lint/correctness/useExhaustiveDependencies: `active` is the re-read trigger
	useEffect(refresh, [refresh, active])
	return { state, refresh }
}
