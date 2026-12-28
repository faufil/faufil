// The single read of session state the rest of this app's UI should
// use. Wraps Better Auth's own `useSession()` with the cached-session fallback of
// `lib/field-session.ts`'s pure `resolveFieldSession`, so every read site (App.tsx,
// MapScreen, MessagesScreen, ProfileScreen, OperationPickerScreen, TeamRoster,
// usePositionTracking, useSentryIdentity, useMessageNotifications) gets one answer
// rather than eight separately-arbitrated ones.
import { useEffect, useState } from 'react'

import {
	type AuthSession,
	clearFieldSessionCache,
	getAuthToken,
	getCachedSession,
	useAuthClient,
} from '../lib/auth-client'
import { type FieldSessionSource, resolveFieldSession } from '../lib/field-session'
import { useFirstReadPending } from './useFirstReadPending'

export interface FieldSessionResult {
	session: AuthSession | null
	source: FieldSessionSource
	// `true` only while the first live read is in flight, a token was found at startup
	// (without one nobody is signed in) and no cached session can be shown. Only
	// the startup splash reads it: Better Auth's `isPending` flips on every refetch.
	isPending: boolean
}

export function useFieldSession(): FieldSessionResult {
	const authClient = useAuthClient()
	const { data: liveSession, isPending, error: liveError } = authClient.useSession()

	// The module-level Keychain cache (auth-client.ts) is the actual source of truth;
	// this mirrors it into render-visible state whenever the live check settles, so a
	// fresh login/token rotation this app run is reflected the next time the live
	// session goes away again (e.g. offline later in the same run).
	const [cachedSession, setCachedSession] = useState<AuthSession | null>(() => getCachedSession())
	// `liveSession` is a trigger (re-sync whenever the live check settles a new value),
	// not read in the body.
	// biome-ignore lint/correctness/useExhaustiveDependencies: see comment above.
	useEffect(() => {
		setCachedSession(getCachedSession())
	}, [liveSession])

	const [startedWithToken] = useState(() => getAuthToken() !== null)
	const firstReadPending = useFirstReadPending(isPending)
	const result = resolveFieldSession({ isPending, liveSession, liveError, cachedSession })

	useEffect(() => {
		if (!result.revokeCache) return
		void clearFieldSessionCache()
		setCachedSession(null)
	}, [result.revokeCache])

	return {
		session: result.session,
		source: result.source,
		isPending: startedWithToken && firstReadPending && result.session === null,
	}
}
