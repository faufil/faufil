// Single merged SSE channel for the whole field session — the fix
// for Android's per-host connection-pool exhaustion bug: React Navigation's
// bottom-tab navigator doesn't unmount a screen on blur (no `unmountOnBlur`
// configured anywhere in this app), and every screen's own subscription used
// to be gated only on app foreground/background state (`useAppStateActive`),
// never on tab focus — so a session that visited a few tabs ended up with up
// to 9 concurrent SSE connections open at once, exhausting OkHttp's
// connection pool and hanging every other in-flight request.
//
// `FieldRealtimeProvider` mounts the one real `useSubscription` this app now
// has (`realtime.subscribeField`), at the level that already survives tab
// switches (MainTabs.tsx, same place the old `realtime.subscribe` subscription
// lived). `useFieldRealtimeEvent` is what every screen that used to open its
// own subscription now calls instead — it registers a callback against the
// shared stream and keeps its own exact filter-by-`event.type`-then-
// invalidate/update logic unchanged, so the observable behavior of each
// screen is identical to before, just sourced from one connection instead of
// its own.

import type { RealtimeEvent } from '@faufil/shared'
import { useSubscription } from '@trpc/tanstack-react-query'
import type { ReactNode } from 'react'
import { createContext, useContext, useEffect, useMemo, useRef } from 'react'

import { onRealtimeStreamError } from '../lib/realtime-access-loss'
import { useTRPC } from '../lib/trpc'
import { useAppStateActive } from './useAppStateActive'

// `subscribeField` yields a subset of this union (see routers/realtime.ts) —
// typing against the full server-side union rather than trying to extract the
// narrower subset from `RouterOutputs` (which infers subscription procedures
// as their raw `AsyncIterable`, not the yielded element type). Type-only
// import, zero runtime footprint — same "safe to import client-side" category
// as `AppRouter` in lib/trpc.ts, unlike this package's actual server-only
// runtime exports (`mqttClient`/`recomputeAssetPosition`/`realtimeEventBus`,
// see their own barrel comment).
//
// `Serialize` below mirrors what actually crosses the wire — this package's
// tRPC init configures no superjson transformer (see `position.ts`'s own
// comment on `listRaw`'s cursor for why), so every `Date` field here is really
// a plain ISO string by the time a client's `onData` sees it, same as any
// other query/mutation output. Recurses into arrays/nested objects (e.g.
// `zone.updated`'s nested `zone` row) for completeness even though this app
// never subscribes to a variant that nests one.
type Serialize<T> = T extends Date
	? string
	: T extends (infer U)[]
		? Serialize<U>[]
		: T extends object
			? { [K in keyof T]: Serialize<T[K]> }
			: T

export type FieldRealtimeEvent = Serialize<RealtimeEvent>

type Listener = (event: FieldRealtimeEvent) => void

interface FieldRealtimeContextValue {
	subscribe: (listener: Listener) => () => void
}

const FieldRealtimeContext = createContext<FieldRealtimeContextValue | null>(null)

interface FieldRealtimeProviderProps {
	operationId: string
	onLeftOperation?: () => void // The stream ended, no longer in the Operation
	children: ReactNode
}

// Mounted once in MainTabs.tsx, wrapping the whole Tab.Navigator — the same
// spot the old `realtime.subscribe` subscription (assignment.changed/
// asset.updated/asset.deleted) used to live, and for the same reason: this is
// the level that survives switching tabs. `enabled: appActive` preserves the
// exact same contract every per-screen subscription used to have on its own
// (`useAppStateActive`'s own comment) — closed on background/inactive,
// reopened (fresh EventSource) on active — just now governing one connection
// instead of up to 9.
export function FieldRealtimeProvider(props: FieldRealtimeProviderProps) {
	const { operationId, onLeftOperation, children } = props
	const trpc = useTRPC()
	const appActive = useAppStateActive()
	// A Set, not an array — registration/teardown is O(1) and every consumer's
	// identity is stable across the listener's own lifetime (each Listener
	// component keeps its own ref, see `useFieldRealtimeEvent` below), so
	// there's never a need to dedupe or preserve call order beyond "fan out to
	// whoever's currently registered".
	const listenersRef = useRef(new Set<Listener>())

	useSubscription(
		trpc.realtime.subscribeField.subscriptionOptions(
			{ operationId },
			{
				enabled: appActive,
				onData: (event) => {
					for (const listener of listenersRef.current) listener(event)
				},
				onError: (error) => onRealtimeStreamError(error, onLeftOperation),
			},
		),
	)

	// Stable across re-renders (empty deps) — the Set instance itself never
	// changes, only its contents, so consumers of the context never need to
	// re-subscribe just because MainTabs re-rendered.
	const value = useMemo<FieldRealtimeContextValue>(
		() => ({
			subscribe: (listener) => {
				listenersRef.current.add(listener)
				return () => listenersRef.current.delete(listener)
			},
		}),
		[],
	)

	return <FieldRealtimeContext.Provider value={value}>{children}</FieldRealtimeContext.Provider>
}

// Registers `onEvent` against the single shared subscription mounted by
// `FieldRealtimeProvider` — the direct replacement for each screen's own
// former `useSubscription(trpc.<domain>.<procedure>.subscriptionOptions(...), { onData })`.
// Always calls the *latest* `onEvent` (ref, not a dependency) so callers don't
// need to memoize it, same "always-latest callback ref" precedent as
// MainTabs.tsx's own `tabNavigationRef`/usePositionTracking.ts's
// `reportMutateRef`. Silently does nothing outside a `FieldRealtimeProvider`
// (no provider mounted, e.g. a screen rendered standalone in a test) rather
// than throwing — the equivalent of the old per-screen tests mocking
// `useSubscription` itself to a no-op.
export function useFieldRealtimeEvent(onEvent: (event: FieldRealtimeEvent) => void): void {
	const context = useContext(FieldRealtimeContext)
	const onEventRef = useRef(onEvent)
	onEventRef.current = onEvent

	useEffect(() => {
		if (!context) return
		return context.subscribe((event) => onEventRef.current(event))
	}, [context])
}
