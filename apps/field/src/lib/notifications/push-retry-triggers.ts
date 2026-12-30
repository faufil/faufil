import { AppState } from 'react-native'

import { onConnectivityChange } from '../connectivity'

// A failed registration retries at once when the network comes back or the app returns to
// the foreground (push-retry.ts keeps 30 s between two attempts).
export function subscribeToRetryTriggers(retryNow: () => void): () => void {
	const stopConnectivity = onConnectivityChange((state) => {
		if (state.online) retryNow()
	})
	const appState = AppState.addEventListener('change', (next) => {
		if (next === 'active') retryNow()
	})
	return () => {
		stopConnectivity()
		appState.remove()
	}
}
