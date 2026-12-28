import { NavigationContainer } from '@react-navigation/native'
import { QueryClientProvider } from '@tanstack/react-query'
import { persistQueryClientSubscribe } from '@tanstack/react-query-persist-client'
import { type MutableRefObject, useEffect, useMemo, useState } from 'react'

import { AuthClientProvider, createFieldAuthClient } from '../lib/auth-client'
import { installFocusManager } from '../lib/focus-manager'
import { recordScreenChange } from '../lib/monitoring'
import { installOnlineManager } from '../lib/online-manager'
import type { PendingJoinLink } from '../lib/pending-join-link'
import { createFieldQueryPersister, fieldDehydrateOptions } from '../lib/query-cache-save'
import { createFieldQueryClient } from '../lib/query-client'
import {
	QUERY_CACHE_MAX_AGE_MS,
	QUERY_CACHE_SCHEMA_VERSION,
	restoreFieldQueryCache,
} from '../lib/query-persistence'
import type { ServerProfile } from '../lib/server-profile'
import { TRPCProvider, createFieldTrpcClient } from '../lib/trpc'
import { RootNavigator } from '../navigation/RootNavigator'
import type { LoginCredentialsDraft } from '../screens/LoginScreen'
import { useTheme } from '../theme'
import { navigationTheme } from '../theme/navigation-theme'

// Everything that depends on the active server profile: switching server
// means recreating `authClient`/`trpcClient`/`QueryClient`. Rather than make each one
// reactive (a stale closure could keep the old server's baseURL), App remounts this
// subtree via `key={profileVersion}`, which drops the React Query cache with it.
//
// That remount used to wipe what the crew had typed into LoginScreen, so
// `loginDraftRef` comes from `App`, which is never remounted (see its own comment).
export function AuthedProviders({
	profile,
	initialJoinLink,
	initialActiveOperationId,
	loginDraftRef,
}: {
	profile: ServerProfile
	initialJoinLink: PendingJoinLink | null
	initialActiveOperationId: string | null
	loginDraftRef: MutableRefObject<LoginCredentialsDraft>
}) {
	const [authClient] = useState(() => createFieldAuthClient(profile))
	const [trpcClient] = useState(() => createFieldTrpcClient(profile))
	const [queryClient] = useState(() => createFieldQueryClient())
	const theme = useTheme()
	const navTheme = useMemo(() => navigationTheme(theme), [theme])
	// The root Stack's own current screen name, so RootNavigator can
	// tell whether it is currently on `Main` (inside an Operation) without a
	// `useNavigationState` call from a component that renders the very navigator it
	// would need to read (that hook only sees an *enclosing* navigator's state, and
	// there is none above this one). `onStateChange` hands back the root's own state
	// directly — no `NavigationContainerRef`/`getRootState()` round trip needed.
	const [topRouteName, setTopRouteName] = useState<string | undefined>(undefined)

	// React Native has no `navigator.onLine`, so without this
	// react-query believes it is perpetually online and fires requests into a void.
	// Wiring it pauses queries with no transport and re-runs them by itself when the
	// network returns — which is the whole of "the network coming back refreshes the
	// views with no user gesture", with no refresh logic of our own.
	//
	// /Sentry FIELD-2 — same reasoning, orthogonal axis: `installFocusManager`
	// pauses the 21 `refetchInterval` polling queries while backgrounded (React Native
	// has no `document.visibilityState` either) instead of letting them pile state
	// updates onto a mount-item queue nothing drains until the next resume.
	useEffect(() => {
		installOnlineManager()
		installFocusManager()
	}, [])

	// Restores the whitelisted reference-data cache from AsyncStorage
	// on mount, and persists further changes to it. Runs once per `queryClient` (i.e.
	// once per profile switch, same as `installOnlineManager` above — `queryClient` is
	// this component's own `useState` init, stable for the component's whole mounted
	// lifetime). `buster` is a hand-bumped schema version, not the app version: tying it
	// to the app version would discard a perfectly good offline cache on every release,
	// which defeats the point of persisting it at all.
	//
	// Restore and ongoing-save are wired separately here
	// (`restoreFieldQueryCache` then `persistQueryClientSubscribe`) instead of through the
	// `persistQueryClient(...)` convenience wrapper this used to call: that wrapper only
	// ever hands back a `restored` promise resolving to `void`, with no way to see which
	// queries the persisted payload actually contained — see `restoreFieldQueryCache`'s
	// own header comment in query-persistence.ts for why that distinction is the fix.
	useEffect(() => {
		// A query whose last refresh failed is saved too (query-cache-save.ts).
		const persister = createFieldQueryPersister()
		let cancelled = false
		let unsubscribeSave: (() => void) | undefined
		void restoreFieldQueryCache(queryClient, persister, {
			maxAge: QUERY_CACHE_MAX_AGE_MS,
			buster: QUERY_CACHE_SCHEMA_VERSION,
		}).then(() => {
			if (!cancelled) {
				unsubscribeSave = persistQueryClientSubscribe({
					queryClient,
					persister,
					buster: QUERY_CACHE_SCHEMA_VERSION,
					dehydrateOptions: fieldDehydrateOptions,
				})
			}
		})
		return () => {
			cancelled = true
			unsubscribeSave?.()
		}
	}, [queryClient])

	return (
		<QueryClientProvider client={queryClient}>
			<TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
				<AuthClientProvider value={authClient}>
					<NavigationContainer
						theme={navTheme}
						onStateChange={(state) => {
							setTopRouteName(state?.routes[state.index]?.name)
							// /Sentry FIELD-4 — orthogonal to `topRouteName` above: this reads
							// the *deepest* active route, not the root Stack's own screen.
							recordScreenChange(state)
						}}
					>
						<RootNavigator
							initialJoinLink={initialJoinLink}
							inOperation={topRouteName === 'Main'}
							initialActiveOperationId={initialActiveOperationId}
							loginDraftRef={loginDraftRef}
						/>
					</NavigationContainer>
				</AuthClientProvider>
			</TRPCProvider>
		</QueryClientProvider>
	)
}
