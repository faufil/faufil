// The intent to join an Operation, persisted rather than held in memory: a restart
// between the join link and the sign-in link that follows it (a round trip through the
// mail app is enough) used to forget it silently. Read in the startup barrier before the
// first render, like `active-operation.ts`. Not a secret, so AsyncStorage is fine.
//
// The link's server address is kept with the id. A value saved by an earlier
// version (the id alone, not JSON) still reads, with no address.

import AsyncStorage from '@react-native-async-storage/async-storage'

export interface PendingJoinLink {
	joinLinkId: string
	serverUrl: string | null
}

const STORAGE_KEY = 'faufil-field-pending-join-link-id'

export async function persistPendingJoinLink(link: PendingJoinLink | null): Promise<void> {
	try {
		if (link) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(link))
		else await AsyncStorage.removeItem(STORAGE_KEY)
	} catch {} // A failed write costs the cross-restart carry, nothing more.
}

export async function loadPendingJoinLink(): Promise<PendingJoinLink | null> {
	try {
		const raw = await AsyncStorage.getItem(STORAGE_KEY)
		if (!raw) return null
		if (!raw.startsWith('{')) return { joinLinkId: raw, serverUrl: null }
		const parsed = JSON.parse(raw) as Partial<PendingJoinLink>
		if (typeof parsed.joinLinkId !== 'string' || !parsed.joinLinkId) return null
		return { joinLinkId: parsed.joinLinkId, serverUrl: parsed.serverUrl ?? null }
	} catch {
		return null
	}
}
