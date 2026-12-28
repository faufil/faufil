// react-query's `onlineManager`, wired to netinfo.
//
// It was never wired, and that is not a missing nicety: React Native has no
// `navigator.onLine`, so react-query's default detection finds nothing and the client
// believes it is **perpetually online**. It kept firing requests into a void while
// netinfo was running right next to it for the POI outbox.
//
// Wiring it buys two behaviours for free, both of which the ticket asks for:
//   - queries go to `fetchStatus: 'paused'` with no transport instead of burning
//     retries against a network that cannot answer;
//   - they **re-run by themselves when the network returns**, which is the whole of
//     "le retour du réseau rafraîchit les vues sans geste utilisateur" — no refresh
//     logic to write.
//
// ⚠️ It does NOT fix the indefinite spinner, it disguises it: a paused query is still
// `isPending`. That correction is `query-load-state.ts`, read by each screen.
//
// A thin seam over the native surface, like `connectivity.ts` itself: nothing here
// decides anything, so nothing here needs testing against a native module.
import { onlineManager } from '@tanstack/react-query'

import { onConnectivityChange, readConnectivity } from './connectivity'
import { recordTransport } from './liaison-store'

// Called once at startup. `setEventListener` keeps the subscription for the lifetime
// of the client and returns nothing, so there is no unsubscribe to hand back — the
// listener lives as long as the app does, which is exactly its intent.
export function installOnlineManager(): void {
	// Seed from the current reading rather than waiting for the first change event:
	// launching inside a tunnel must not look online until the network next moves.
	void readConnectivity().then((state) => {
		onlineManager.setOnline(state.online)
		recordTransport(state.online)
	})

	onlineManager.setEventListener((setOnline) =>
		onConnectivityChange((state) => {
			setOnline(state.online)
			// The transport is one of the Liaison's two sources — losing it
			// is decisive on its own, regaining it is not.
			recordTransport(state.online)
		}),
	)
}
