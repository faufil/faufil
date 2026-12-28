import { useEffect, useState } from 'react'

import { performLocalWipe } from '../lib/perform-local-wipe'
import {
	isSessionRevoked,
	resetSessionRevocation,
	subscribeToSessionRevocation,
} from '../lib/session-revocation-store'

export interface SessionRevocationWipeResult {
	wiped: boolean
	// Called once the "session was revoked" message has been shown and the crew member
	// has moved on (RootNavigator calls this the moment a session goes live again) — see
	// this file's own header comment for the bug it closes.
	clear: () => void
}

// /4 — mounted once at RootNavigator (App.tsx), for the whole
// app lifetime: the one place that turns a tripped `session-revocation-store` into the
// actual wipe, and tells the caller once it's done so the login screen it's about to
// render can say what happened rather than presenting a bare re-login.
//
// The store can trip either before this hook mounts (a query that failed while some
// other screen was still up) or any time after — both are handled: the mount-time check
// below covers the former, the subscription covers the latter.
//
// `wiped` would otherwise stay `true` for the rest of the process once tripped once: a
// crew member who wipes, logs back in, then later hits an *ordinary* session expiry
// would wrongly see "your session was revoked" a second time. `clear()` is the escape
// hatch — called once a session goes live again, never automatically here.
export function useSessionRevocationWipe(): SessionRevocationWipeResult {
	const [wiped, setWiped] = useState(false)

	useEffect(() => {
		let cancelled = false

		function runWipe() {
			void performLocalWipe().then(() => {
				// Reset before flipping local state: a resubscribe/remount racing this
				// promise must never observe "revoked" for a wipe that already ran.
				resetSessionRevocation()
				if (!cancelled) setWiped(true)
			})
		}

		if (isSessionRevoked()) runWipe()
		const unsubscribe = subscribeToSessionRevocation(runWipe)
		return () => {
			cancelled = true
			unsubscribe()
		}
	}, [])

	return { wiped, clear: () => setWiped(false) }
}
