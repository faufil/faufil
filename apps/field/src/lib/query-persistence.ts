// Persists a whitelisted slice of the field app's react-query cache
// to AsyncStorage, so a restart while offline still shows the current Operation's
// reference data (POI, Zones, type catalogs, roster, the Operation itself, the crew
// member's own current Assignment) instead of a blank screen. `createFieldQueryClient`
// (query-client.ts) has never persisted anything — the cache lived in memory and died
// with the process, and only the session and the map background were persisted; this
// is the third and last piece of "hors réseau" from a cold restart.
//
// A whitelist, not "everything that passes through" (the ticket's own wording).
// Everything else falls into one of two buckets, deliberately excluded:
//   - Live-position data (`position.*`) carries its own Fraîcheur axis
//     — a Moyen frozen on yesterday's position at restart is exactly the dangerous lie
//     the ADR names ("en ligne + périmé"). It is simply never in this whitelist, so it
//     is never restored, which trivially satisfies "never rendered as fresh from cache".
//   - Messages have their own read/unread semantics and thread model — a separate
//     concern the ticket explicitly defers.
import AsyncStorage from '@react-native-async-storage/async-storage'
import type { DehydratedState, QueryClient, QueryKey } from '@tanstack/react-query'
import { hydrate } from '@tanstack/react-query'
import type { Persister } from '@tanstack/react-query-persist-client'

// Exact `router.procedure` paths, matched against `@trpc/tanstack-react-query`'s own
// queryKey shape — confirmed against that package's `getQueryKeyInternal`
// (node_modules/@trpc/tanstack-react-query/dist/index.mjs) rather than assumed:
// `queryKey` is `[[...pathSegments], {input?, type?}]`, so `queryKey[0]` is the split
// path (e.g. `['poi', 'list']`). Matching the exact joined path rather than the first
// segment is deliberate: a whole-router allowlist would silently sweep in every
// future procedure added to, say, `assignment`, including ones with no place here.
// Exported so `query-client.ts` can raise `gcTime` on exactly these queries,
// see the comment on `createFieldQueryClient` for why that's needed.
export const PERSISTED_QUERY_PATHS = new Set<string>([
	'operation.get',
	'poi.list',
	'poiType.list',
	'zone.list',
	'zoneType.list',
	'assetStatus.list',
	'assignment.myCurrent',
	'assignment.listMyOrganizationRoster',
])

export function shouldPersistQuery(queryKey: QueryKey): boolean {
	const pathSegments = queryKey[0]
	if (!Array.isArray(pathSegments)) return false
	return PERSISTED_QUERY_PATHS.has(pathSegments.join('.'))
}

// Bumped by hand whenever `PERSISTED_QUERY_PATHS` above changes, or a persisted
// procedure's response shape changes in a way old cached data wouldn't satisfy —
// deliberately not tied to the app version (`getAppVersionValue`), which would discard
// a perfectly good offline cache on every release, defeating the point of having one.
export const QUERY_CACHE_SCHEMA_VERSION = 'v1'

// A real Operation can run for days, and this cache exists specifically to survive a
// restart deep into one — an aggressive bound would defeat its own purpose. But it is
// still a bound, not "forever": an install nobody has opened in over a week should not
// silently resurrect a week-old Operation as if it were current.
export const QUERY_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

export const QUERY_CACHE_STORAGE_KEY = 'faufil-field-query-cache'

// Precedent (`clearFieldSessionCache`) — the persisted cache must not outlive the
// session it belongs to. Three triggers, same as that precedent: sign-out, account
// deletion (routes through the same sign-out call, see useSignOut.ts), and a server
// profile switch — the last one is the one AsyncStorage-keyed persistence adds a real
// new risk for for: `AuthedProviders` (App.tsx) remounts with a fresh in-memory
// `QueryClient` on profile switch, but the persisted AsyncStorage entry is keyed
// globally, not per profile — without this, the *next* profile's fresh QueryClient
// would restore the *previous* profile's Operation data on its very first mount.
// `AsyncStorage.removeItem` on a missing key is a no-op, so this is safe to call
// unconditionally.
export async function clearPersistedQueryCache(): Promise<void> {
	await AsyncStorage.removeItem(QUERY_CACHE_STORAGE_KEY)
}

export interface PersistableQuerySnapshot {
	queryKey: QueryKey
	// `Query.queryHash` (`@tanstack/query-core`'s stable JSON serialization of
	// `queryKey`) — the key `restoredUpdateCounts` below is keyed by, since a `QueryKey`
	// array is a poor Map key (reference-unequal on every render).
	queryHash: string
	dataUpdatedAt: number
	// `Query.state.dataUpdateCount` — incremented on every successful fetch, restored
	// verbatim from AsyncStorage on cold start along with everything else in the
	// persisted snapshot. The signal `oldestPersistedDataAge` below actually keys off:
	// unchanged since restore means genuinely still-restored data, not a live fetch that
	// merely happens to look old.
	dataUpdateCount: number
	hasData: boolean
	// `Query.getObserversCount() > 0`. A query with zero observers has no
	// mounted `useQuery` watching it, so nothing will ever refetch it and clear it out
	// of `restoredUpdateCounts` naturally — see `oldestPersistedDataAge` below for why
	// that turns it into a false positive rather than a merely slow-to-refresh one.
	hasObserver: boolean
}

// The oldest `dataUpdatedAt` among the whitelisted queries that are
// both holding data *and* still serving exactly what the persisted cache restored (no
// successful fetch has replaced it since), or null when none qualify.
//
// `restoredUpdateCounts` is the `queryHash → dataUpdateCount` snapshot taken the moment
// the persisted cache was restored into this launch's QueryClient (see
// `markQueriesRestored` below) — null before any restore has completed, in which case
// nothing can be "restored" yet and this returns null unconditionally. A query counts as
// still-restored iff its *current* `dataUpdateCount` still equals the value captured at
// restore time: a successful fetch always increments the count, so the moment one lands
// the query silently drops out of eligibility — no explicit "clear" step needed.
//
// This deliberately does NOT reduce to "is `dataUpdatedAt` old" (the original
// shape): a query fetched once at session start and never refetched since would look
// arbitrarily old by that measure despite never having touched the persisted cache at
// all — precisely the false positive to rule out (see the issue's own
// "ces données viennent de la restauration... pas la Liaison est perdue" framing, and
// On why a raw timestamp read the wrong way lies). Provenance, not age, is
// the condition; the *oldest*, not the newest, remains the answer to "as of when can
// this screen be trusted" once a query qualifies at all.
//
// Provenance alone still isn't enough: a query also has to be *observed*
// (`hasObserver`, i.e. some mounted `useQuery` is watching it) to ever have a chance of
// leaving the restored set again. Two ways a restored query ends up with zero
// observers, both real: the screen that reads it was never visited this launch (the
// other seven persisted paths are split across MapScreen/AssetScreen/MessagesScreen,
// so e.g. staying on Messages leaves `poi.list` unobserved), or the Operation changed —
// each `useQuery` re-points its observer at the new Operation's queryKey and the old
// one's entry is left with none, sitting in cache until its 7-day `gcTime`
// elapses. Neither will ever refetch, so without this check the banner reports an age
// that keeps growing forever on a perfectly healthy Liaison. Restricting to observed
// queries makes the condition exactly the banner's own rule: "*this view* is still
// showing what the persisted cache restored" — not any view, this one.
//
// Pure on purpose — the reactive wiring over the live QueryCache lives in
// useRestoredCacheAge.ts, kept as a thin adapter so this stays testable with plain
// arrays/Maps, no QueryClient required.
export function oldestPersistedDataAge(
	queries: PersistableQuerySnapshot[],
	restoredUpdateCounts: Map<string, number> | null,
): number | null {
	const eligible = stillRestoredQueries(queries, restoredUpdateCounts)
	if (eligible.length === 0) return null
	return Math.min(...eligible.map((query) => query.dataUpdatedAt))
}

// The queries `oldestPersistedDataAge` dates; the refetch targets the same ones.
export function stillRestoredQueries(
	queries: PersistableQuerySnapshot[],
	restoredUpdateCounts: Map<string, number> | null,
): PersistableQuerySnapshot[] {
	if (!restoredUpdateCounts) return []
	return queries.filter(
		(query) =>
			query.hasData &&
			query.hasObserver &&
			shouldPersistQuery(query.queryKey) &&
			restoredUpdateCounts.get(query.queryHash) === query.dataUpdateCount,
	)
}

// Called once, right after the persisted payload has been read (see
// `restoreFieldQueryCache` below), to snapshot the `dataUpdateCount` each query held *in
// that payload* — not whatever happens to be sitting in the live QueryCache at the time.
// Kept outside React state deliberately — the same "state persisted/tracked outside
// React" precedent (`active-operation.ts`, `mission-context.ts`,
// `last-report.ts`): this is bookkeeping about the QueryClient's own history, not UI
// state, and `useRestoredCacheAge.ts` only needs to read it, never to own it.
//
// A `WeakMap<QueryClient, ...>` rather than a single module-level Map: `AuthedProviders`
// (App.tsx) creates a fresh QueryClient per server-profile switch, and a snapshot taken
// against the previous profile's QueryClient must never leak into the new one's reading.
//
// This used to snapshot `queryClient.getQueryCache().getAll()`
// instead, i.e. whatever was live in the cache the moment the `restored` promise settled.
// That's wrong: `AuthedProviders`'s persist effect is an *ancestor* effect, so a
// same-launch, already-online `useQuery` on a mounted screen (e.g. `assignment.myCurrent`
// on the operation picker) can fire and land *before* this AsyncStorage read even starts,
// let alone finishes — React fires effects bottom-up on mount, and parsing a multi-day,
// multi-entity persisted blob is not instant. That live-fetched query would then get its
// *live* `dataUpdateCount` (from the fetch, not from any restore) captured as its
// "restored" baseline, and `oldestPersistedDataAge` would report it as still-restored
// forever — the exact "shown as cache when it was never touched by restore" bug AC3
// forbids. Snapshotting the payload itself instead closes the window: a query whose live
// count already diverges from what was actually persisted (in either direction) fails the
// `===` check in `oldestPersistedDataAge` immediately, restore race or not.
const restoredUpdateCountsByClient = new WeakMap<QueryClient, Map<string, number>>()

export function markQueriesRestored(
	queryClient: QueryClient,
	restoredQueries: DehydratedState['queries'],
): void {
	const snapshot = new Map(
		restoredQueries.map((query) => [query.queryHash, query.state.dataUpdateCount] as const),
	)
	restoredUpdateCountsByClient.set(queryClient, snapshot)
}

export function getRestoredQueryUpdateCounts(queryClient: QueryClient): Map<string, number> | null {
	return restoredUpdateCountsByClient.get(queryClient) ?? null
}

// Replaces the `persistQueryClient(...)` convenience wrapper
// App.tsx used to call for the restore half of the job. That wrapper only ever hands back
// a `restored` promise that resolves to `void`, with no way to see the payload it read —
// which is exactly what `markQueriesRestored` above now needs to snapshot correctly.
// Reimplements the same restore semantics `persistQueryClientRestore`
// (`@tanstack/query-persist-client-core`) has: a missing/expired/version-busted payload
// removes the stored entry and hydrates nothing; a valid one hydrates the QueryClient and
// is the payload `markQueriesRestored` snapshots from. Either way `markQueriesRestored`
// still runs (with an empty snapshot when nothing was restored) so
// `getRestoredQueryUpdateCounts` reads "restore ran, nothing qualifies" rather than
// "restore hasn't happened yet" (`oldestPersistedDataAge`'s `null` case).
//
// App.tsx still owns wiring `persistQueryClientSubscribe` for *ongoing* saves after this
// resolves — that half never touched the live cache at restore time and isn't part of
// this bug.
export async function restoreFieldQueryCache(
	queryClient: QueryClient,
	persister: Persister,
	options: { maxAge: number; buster: string },
): Promise<void> {
	let restoredQueries: DehydratedState['queries'] = []
	try {
		const persistedClient = await persister.restoreClient()
		if (persistedClient) {
			const expired = Date.now() - persistedClient.timestamp > options.maxAge
			const busted = persistedClient.buster !== options.buster
			if (expired || busted) {
				await persister.removeClient()
			} else {
				hydrate(queryClient, persistedClient.clientState)
				restoredQueries = persistedClient.clientState.queries
			}
		}
	} catch (err) {
		if (__DEV__) {
			console.error(err)
			console.warn(
				'Encountered an error attempting to restore client cache from persisted location. As a precaution, the persisted cache will be discarded.',
			)
		}
		await persister.removeClient()
	} finally {
		markQueriesRestored(queryClient, restoredQueries)
	}
}
