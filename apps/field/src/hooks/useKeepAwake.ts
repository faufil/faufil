import { useEffect } from 'react'

import KeepAwake from '../lib/keep-awake'

// Holds a screen wake-lock for as long as `enabled` stays true, releasing
// it as soon as it flips false (Navigation mode turned off, or the map screen
// unmounts). Imperative activate/deactivate rather than the library's own
// `<KeepAwake/>`/`useKeepAwake()` (which key the lock to a component's mere
// mount) because the lock here is gated on a runtime flag, not on this screen
// being rendered — the map stays mounted while Navigation mode is off.
export function useKeepAwake(enabled: boolean): void {
	useEffect(() => {
		if (!enabled) return
		KeepAwake.activate()
		return () => {
			KeepAwake.deactivate()
		}
	}, [enabled])
}
