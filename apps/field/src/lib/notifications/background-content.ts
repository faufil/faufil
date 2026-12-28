import type { NotificationContent } from '@faufil/domain'

import { getAuthToken, loadCachedToken } from '../auth-client'
import { loadStoredSelection, resolveProfile } from '../server-profile'
import { createFieldTrpcClient } from '../trpc'

// A push reaching a closed app has no React tree: the session and the server are read
// from storage, as the background geolocation task does. Signed out: no request, and the
// notification keeps its categorical text.
export async function backgroundContentFetcher(): Promise<
	((logEntryId: string) => Promise<NotificationContent>) | undefined
> {
	try {
		await loadCachedToken()
		if (!getAuthToken()) return undefined
		const client = createFieldTrpcClient(resolveProfile(await loadStoredSelection()))
		return (logEntryId) => client.notification.content.query({ logEntryId })
	} catch {
		return undefined
	}
}
