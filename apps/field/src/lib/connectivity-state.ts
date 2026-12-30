// The pure half of connectivity awareness, kept out of connectivity.ts so it can
// be tested with no native module: importing @react-native-community/netinfo at all is
// enough to make a Jest run fail, the same trap app-version.ts documents for RNDeviceInfo.

export interface ConnectivityState {
	// `true` only when the OS says both connected *and* reachable. A phone attached to a
	// captive-portal wifi is "connected" and can reach nothing — draining the outbox there
	// would burn attempts against a network that refuses every one.
	online: boolean
	// What carries it, for the map's send pill: Wi-Fi, mobile data, or anything else.
	transport?: InternetTransport
}

export type InternetTransport = 'wifi' | 'cellular' | 'other'

// The transition that matters is offline → online. Reacting to every state change would
// also fire on "online → online" chatter (a wifi handover, a signal strength change),
// which is a pointless burst of attempts.
export function becameOnline(previous: ConnectivityState | null, next: ConnectivityState): boolean {
	if (!next.online) return false
	// No previous reading — the first one counts as a transition if we are online, so a
	// launch with a full outbox and coverage drains immediately rather than waiting for
	// the network to drop and come back.
	if (previous === null) return true
	return previous.online === false
}

// `isInternetReachable` is null while the OS has not decided yet. Treated as "assume
// reachable if connected": a false negative only delays a send, and the send itself is
// the real test — a failed attempt just re-queues.
export function toConnectivityState(state: {
	isConnected: boolean | null
	isInternetReachable: boolean | null
	type?: string
}): ConnectivityState {
	const transport = state.type === 'wifi' || state.type === 'cellular' ? state.type : 'other'
	return { online: Boolean(state.isConnected) && (state.isInternetReachable ?? true), transport }
}
