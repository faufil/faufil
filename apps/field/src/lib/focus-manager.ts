// /Sentry FIELD-2 — react-query's `focusManager`, wired to `AppState`.
//
// It was never wired, and that is not a missing nicety: React Native has no
// `document.visibilityState`, so react-query's default detection finds nothing and
// `focusManager.isFocused()` answers `true` forever. `refetchIntervalInBackground: false`
// (the default on every polling query in this app) therefore protects nothing — the 21
// `refetchInterval: 15_000` queries across MapScreen/AssetScreen/MessagesScreen/MainTabs/
// TeamRoster keep firing while backgrounded, piling state updates (and the re-renders they
// trigger) onto a Fabric mount-item queue nothing drains until the next resume. That queue
// is what OOMs on return in FIELD-2 — the literal recurrence `installOnlineManager`
// never touched, since going offline and losing focus are different axes.
//
// Wiring it buys the same "just works" react-query already gives `onlineManager`: paused
// polling in the background, resumed by itself the moment the app comes back — no refresh
// logic to write here either.
//
// A thin seam over the native surface, like `online-manager.ts` itself: nothing here
// decides anything, so nothing here needs testing against a native module.
import { focusManager } from '@tanstack/react-query'
import { AppState } from 'react-native'

// Called once at startup, alongside `installOnlineManager`. `setEventListener` keeps the
// subscription for the lifetime of the client and returns nothing, so there is no
// unsubscribe to hand back — the listener lives as long as the app does.
export function installFocusManager(): void {
	// Seed from the current state rather than waiting for the first transition: a cold
	// launch already backgrounded (rare, but AppState.currentState can start non-'active'
	// on Android) must not be treated as focused until the app actually comes forward.
	focusManager.setFocused(AppState.currentState === 'active')

	focusManager.setEventListener((setFocused) => {
		const subscription = AppState.addEventListener('change', (state) => {
			setFocused(state === 'active')
		})
		return () => subscription.remove()
	})
}
