import NetInfo, { type NetInfoState } from '@react-native-community/netinfo'

import { logConnectivity } from './connectivity-log'
import { type ConnectivityState, toConnectivityState } from './connectivity-state'

// A thin seam over NetInfo: every decision lives in connectivity-state.ts, testable without
// the native module. Every state read here also goes to the diagnostic log when it changes.
function seen(state: NetInfoState): ConnectivityState {
	const connectivity = toConnectivityState(state)
	logConnectivity(connectivity.online, state.type)
	return connectivity
}

// `refresh`: asks Android again instead of returning the last state NetInfo kept, which can be
// stale after Android cut then restored the network of an app in the background.
export async function readConnectivity({ refresh = false } = {}): Promise<ConnectivityState> {
	try {
		return seen(await (refresh ? NetInfo.refresh() : NetInfo.fetch()))
	} catch (error) {
		console.warn('[connectivity] could not read the network state', error)
		// Optimistic on failure: if we cannot tell, let the attempt itself decide.
		return { online: true, transport: 'other' }
	}
}

// Fires on every change. Returns its own unsubscribe.
export function onConnectivityChange(listener: (state: ConnectivityState) => void): () => void {
	return NetInfo.addEventListener((state) => listener(seen(state)))
}
