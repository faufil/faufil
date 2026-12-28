// AppState-driven reconnection for the SSE transport
// (docs/research/rn-sse-feasibility.md §2-3, docs/research/rn-sse-new-arch-spike.md
// §recommandation 4): `react-native-sse`'s maintainer confirms the package
// relies on `XMLHttpRequest`'s `onreadystatechange`, which simply doesn't
// fire while the app isn't active — it neither closes nor reopens the
// connection itself on background/foreground transitions, that's left to the
// app. Screen-off/lock counts as backgrounding from both OSes' own lifecycle
// docs (cited in the feasibility research) — not a separate "still
// foreground" case to special-case.
//
// A subscription gated by this hook's return value (via `enabled`) gets
// closed the moment the app leaves `active` and reopened — a fresh
// `EventSource`, not a resume — the next time it returns, rather than
// trusting react-native-sse's own reconnection loop to survive a state it
// was never designed to run through.

import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

export function useAppStateActive(): boolean {
	const [active, setActive] = useState(AppState.currentState === 'active')

	useEffect(() => {
		const subscription = AppState.addEventListener('change', (state) => {
			setActive(state === 'active')
		})
		return () => subscription.remove()
	}, [])

	return active
}
