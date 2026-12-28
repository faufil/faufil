import NetInfo from '@react-native-community/netinfo'

import { type ConnectivityState, toConnectivityState } from './connectivity-state'

// The app's connectivity awareness, which it did not have at all.
//
// Nothing in the codebase consulted the network state before this: the only persisted
// queue (position reports) is driven by the *failure* of a send, never by connectivity
// coming back. That is the difference the ticket asks for — retrying after a failure only
// helps someone still holding their phone, whereas a queue that wakes on reconnection
// gets a responder's points out while they are busy doing something else.
//
// A thin seam over the native surface and nothing else, same as device-info.ts: every
// decision lives in connectivity-state.ts so it can be tested without the native module.

export async function readConnectivity(): Promise<ConnectivityState> {
	try {
		return toConnectivityState(await NetInfo.fetch())
	} catch (error) {
		console.warn('[connectivity] could not read the network state', error)
		// Optimistic on failure: if we cannot tell, let the attempt itself decide.
		return { online: true }
	}
}

// Fires on every change. Returns its own unsubscribe.
export function onConnectivityChange(listener: (state: ConnectivityState) => void): () => void {
	return NetInfo.addEventListener((state) => listener(toConnectivityState(state)))
}
