// tRPC client — `splitLink` routes subscription operations to
// `httpSubscriptionLink` (SSE) and everything else to the existing
// `httpBatchLink`, same routing shape as apps/command's own client. Reused
// across server profiles via `createFieldTrpcClient`, same as
// before this ticket. Authenticates via the same Bearer token as
// auth-client.ts, replayed manually since tRPC's own fetch/EventSource don't
// go through the Better Auth client.

import './sse-polyfills'

import type { AppRouter } from '@faufil/shared'
import { createTRPCClient, httpLink, httpSubscriptionLink, splitLink } from '@trpc/client'
import { createTRPCContext } from '@trpc/tanstack-react-query'
import RNEventSource from 'react-native-sse'

import { getAuthToken } from './auth-client'
import { createDiagnosticLoggingFetch } from './diagnostic-log'
import { createTimeoutFetch } from './fetch-timeout'
import type { ServerProfile } from './server-profile'

// `react-native-sse`'s `EventSource` tracks connection state as its own
// `status` field, not the DOM `EventSource.readyState` tRPC's
// `EventSourceLike.Instance` requires structurally — confirmed by the spike
// (docs/research/rn-sse-new-arch-spike.md §1) by reading
// node_modules/react-native-sse/src/EventSource.js directly (no `readyState`
// anywhere in the file) against @trpc/server's sse.types.ts and the runtime
// check in sse.ts (`eventSource.readyState === eventSource.CLOSED`) that
// gates whether an `error` event is treated as fatal or as a recoverable
// "connecting" blip.
//
// A real consequence, beyond the type checker: with `readyState`
// always `undefined`, that check is always `false`, so
// `httpSubscriptionLink`'s `connectionState` never reaches a genuine
// `state: 'error'`/closed terminal state through this path — every SSE-level
// error surfaces as `state: 'connecting'` instead, regardless of whether
// react-native-sse is actually still retrying underneath. It does still
// retry on its own (`pollingInterval`, default 5000ms) so this isn't a hang,
// but this app can't distinguish "still trying" from "truly dead" through
// tRPC's own connection-state callback alone — the spike's recommendation
// was an application-level timeout if that signal is ever needed, not
// relied on here.
//
// The cast below is required by this exact structural mismatch — casting
// through a purpose-built constructor type (rather than the ambient DOM
// `typeof EventSource`) keeps `eventSourceOptions`'s inferred init-dict type
// as react-native-sse's own `EventSourceOptions` (which has `headers`)
// instead of DOM's `EventSourceInit` (which only has `withCredentials` and
// would silently reject the `headers` object needed here for the Bearer
// token). react-native-sse's own `.d.ts` doesn't declare
// `CLOSED`/`CONNECTING`/`OPEN` as instance properties either, even though its
// JS source does set them via class fields.
type RNEventSourceCtor = new (
	url: string,
	init?: ConstructorParameters<typeof RNEventSource>[1],
) => InstanceType<typeof RNEventSource> & {
	readyState: number
	readonly CLOSED: number
	readonly CONNECTING: number
	readonly OPEN: number
}
const EventSourcePonyfill = RNEventSource as unknown as RNEventSourceCtor

export type { RouterOutputs } from '@faufil/shared'

// One client per server profile — see createFieldAuthClient's
// comment in auth-client.ts for why this is a factory, not a fixed export.
export function createFieldTrpcClient(profile: ServerProfile) {
	return createTRPCClient<AppRouter>({
		links: [
			splitLink({
				condition: (op) => op.type === 'subscription',
				true: httpSubscriptionLink({
					url: `${profile.apiUrl}/trpc`,
					EventSource: EventSourcePonyfill,
					eventSourceOptions: async () => {
						const token = getAuthToken()
						return {
							headers: {
								Origin: profile.requestOrigin,
								...(token ? { Authorization: `Bearer ${token}` } : {}),
							},
						}
					},
				}),
				// `httpLink`, NOT `httpBatchLink`: the latter groups calls scheduled in the
				// same tick behind a `setTimeout(…, 10ms)`, and Android freezes JS timers
				// as soon as the Activity backgrounds — even with the SDK's foreground
				// service alive. A batched request then never leaves: it neither resolves
				// nor rejects, so the timeout below can't fire and the retry queue never
				// sees a failure to retry. Losing cross-procedure batching costs little
				// here; the position stream — which was the request volume — left tRPC
				// entirely for the location SDK's own native HTTP service.
				false: httpLink({
					url: `${profile.apiUrl}/trpc`,
					// Every non-subscription request goes through this
					// wrapper, so a diagnostic log export can show whether a problem
					// was a genuine network failure rather than only guessing from
					// symptoms further up the stack.
					// The timeout sits UNDER the diagnostic logger, so a request
					// that hits the ceiling is logged as the network failure it now is
					// ("network failure for …: Request timed out after 15000 ms") rather
					// than silently pending forever. Without it, `XMLHttpRequest.timeout`
					// defaults to 0 and a blocked request never rejects at all — which is
					// why the retry queue built for exactly that case had never once fired
					// in a real field trace. See fetch-timeout.ts.
					fetch: createDiagnosticLoggingFetch(createTimeoutFetch(fetch)),
					async headers() {
						const token = getAuthToken()
						return {
							Origin: profile.requestOrigin,
							...(token ? { Authorization: `Bearer ${token}` } : {}),
						}
					},
				}),
			}),
		],
	})
}

// `useTRPCClient` — the plain vanilla client (`.mutate()`/`.query()`
// directly), same instance `AuthedProviders` (App.tsx) passed into
// `TRPCProvider` below, as opposed to `useTRPC`'s react-query-flavored proxy
// (`.mutationOptions()`/`.queryOptions()`). The headless task has no
// React tree at all, so it builds its own client via `createFieldTrpcClient`
// directly instead. Positions no longer travel this way at all; what is left on
// this client is everything else the field app reads and writes.
export const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>()
