// tRPC client — `AppRouter` imported as a type only, never `appRouter`
// itself, so no server code leaks into this bundle. `splitLink` routes subscription
// operations (`realtime.subscribe`, the single generic channel for every domain,
// first migrated domain: Position) to `httpSubscriptionLink` (SSE),
// everything else to `httpBatchStreamLink`.
// `eventSourceOptions.withCredentials` is required for the session cookie to be sent —
// unlike a same-origin request, `EventSource` doesn't send cookies cross-origin by
// default (App PC and the API run on different ports), mirroring `httpBatchStreamLink`'s
// explicit `credentials: 'include'` below.
//
// `httpBatchStreamLink`, NOT the plain `httpBatchLink`: the latter buffers the
// whole batch response until every co-batched procedure has resolved (no NDJSON
// streaming), so a single slow query in a batch of a dozen (the workspace mounts
// ~12 queries in one tick — team/asset/assetStatus/assetType/poiType/zoneType/...)
// holds up every other query in that same batch, however fast it resolved on its own.
// That's what made `poiType.list` intermittently look unresolved for 30s under e2e
// parallel load: it wasn't `poiType.list` itself that was slow, it was whichever
// sibling in the batch was. Streaming resolves each procedure independently as soon
// as it's done. App Terrain deliberately keeps `httpLink` (see its own trpc.ts) for an
// unrelated reason (Android backgrounding freezes JS timers) — that reasoning doesn't
// apply here, and losing cross-procedure batching isn't a concern either way since
// this is per-procedure streaming, not the loss of batching itself.

import type { AppRouter } from '@faufil/shared'
import {
	createTRPCClient,
	httpBatchStreamLink,
	httpSubscriptionLink,
	splitLink,
} from '@trpc/client'
import { createTRPCContext } from '@trpc/tanstack-react-query'
import { API_URL } from './runtime-config'

export type { RouterOutputs } from '@faufil/shared'
const TRPC_URL = `${API_URL}/trpc`

export const trpcClient = createTRPCClient<AppRouter>({
	links: [
		splitLink({
			condition: (op) => op.type === 'subscription',
			true: httpSubscriptionLink({ url: TRPC_URL, eventSourceOptions: { withCredentials: true } }),
			false: httpBatchStreamLink({
				url: TRPC_URL,
				fetch(url, options) {
					return fetch(url, { ...options, credentials: 'include' })
				},
			}),
		}),
	],
})

export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>()
