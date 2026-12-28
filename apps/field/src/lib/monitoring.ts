import * as Sentry from '@sentry/react-native'
import type { ComponentType } from 'react'
import type { AppStateStatus } from 'react-native'

import { dropServerCheckBreadcrumb } from './breadcrumb-filter'

// Crash reporting for the App Terrain (beta) — captures both JS errors and, via
// the native SDK, native crashes (e.g. the `std::bad_alloc` a plain device log
// only shows as an uncaught C++ termination), plus iOS App Hang detection (main
// thread frozen ≥5s). Kept deliberately lean for the beta: crashes/errors/
// hangs only, no performance tracing, no session replay.
//
// The DSN is a client-embeddable ingestion key, but it identifies Faufil's Sentry
// project, so it is not committed: a fork built as-is must not report to it.
// The build supplies `NAVIS_SENTRY_DSN` (env or gitignored `sentry-dsn.local`), inlined
// by babel.config.js at the site below. Absent ⇒ Sentry no-ops. Read per call, so testable.
function sentryDsn(): string | undefined {
	return process.env.NAVIS_SENTRY_DSN || undefined
}

export function initMonitoring(): void {
	// No DSN yet (or a Metro/dev run) ⇒ don't initialise, so nothing is sent while
	// developing and the app behaves identically to before Sentry existed.
	if (!sentryDsn() || __DEV__) return
	Sentry.init({
		dsn: sentryDsn(),
		// Native crash capture is the whole point here (the launch/40s-in crashes
		// tested at beta are native), so leave `enableNative` on (its default).
		tracesSampleRate: 0,
		// /Sentry FIELD-4 — App Hang tracking stays on (a phone frozen in a field
		// User's hand is what the diagnostic log exists to catch), but at 5 s: the
		// SDK's 2 s default fired on a cold React Native start (FIELD-4). iOS only.
		enableAppHangTracking: true,
		appHangTimeoutInterval: 5,
		beforeBreadcrumb: dropServerCheckBreadcrumb,
		// Beta build identity — surfaced on every event so a crash report says which
		// build it came from. Wired to a real value alongside #? (versionName is
		// `0.0.0` in-app today); left as the app version for now.
		environment: __DEV__ ? 'development' : 'production',
	})
}

// Wrap the root component: installs Sentry's error boundary and ties captured
// events to the component tree. A no-op passthrough when the DSN is unset, so it's
// safe to apply unconditionally at the registration site. The RN root takes no
// props, so a plain `ComponentType` is enough.
export function wrapRoot(App: ComponentType): ComponentType {
	if (!sentryDsn() || __DEV__) return App
	return Sentry.wrap(App as ComponentType<Record<string, unknown>>) as ComponentType
}

// Attach the logged-in user's INTERNAL id to Sentry, and nothing
// else: no email, no name. The link from a crash to a person is a lookup in our own
// database, which is enough for the need (is this crash hitting one tester or ten?)
// and keeps a directly-identifying field out of Sentry. Driven reactively by the
// session (see useSentryIdentity): a non-null id is set on login and replaced on an
// account switch; `null` clears it on logout and on account deletion, so a crash
// after logout is never attributed to the previous account. Mapping the id to `{ id }`
// here is the single point that guarantees "id and nothing else" reaches Sentry. Same
// DSN/`__DEV__` no-op gate as init/wrap — dev and DSN-less builds send nothing.
export function setMonitoringUser(userId: string | null): void {
	if (!sentryDsn() || __DEV__) return
	Sentry.setUser(userId === null ? null : { id: userId })
}

// /Sentry FIELD-2 — before this, attributing a background-OOM crash to its actual
// scenario meant hand re-deriving it from `app_start_time`/`in_foreground` after the
// fact (exactly what this ticket's own investigation had to do). These buckets are
// coarse on purpose — a crash report is a lookup key, not a stopwatch, and coarse
// buckets are also what keeps Sentry issue grouping stable across two sessions that
// spent 4h31 vs. 4h37 in the background.
export type BackgroundDurationBucket = '<1min' | '<15min' | '<1h' | '<4h' | '4h+'

export function bucketBackgroundDurationMs(ms: number): BackgroundDurationBucket {
	if (ms < 60_000) return '<1min'
	if (ms < 15 * 60_000) return '<15min'
	if (ms < 60 * 60_000) return '<1h'
	if (ms < 4 * 60 * 60_000) return '<4h'
	return '4h+'
}

// Called on every `AppState` transition (see `useAppStateTelemetry`, mounted once at
// the app root). `backgroundDurationMs` is only known — and only meaningful — on the
// transition back OUT of background, so it's `null` on every other transition: a
// breadcrumb is still recorded (the sequence of transitions itself is evidence, same
// as a past crash reconstruction needed `app_start_time`), but the tag is set only then,
// since a scope-level tag persists onto whatever event fires next and a stale bucket
// from entering background would misattribute a crash that has nothing to do with a
// background stay.
export function recordAppStateTransition(
	from: AppStateStatus,
	to: AppStateStatus,
	backgroundDurationMs: number | null,
): void {
	if (!sentryDsn() || __DEV__) return
	Sentry.addBreadcrumb({
		category: 'app.lifecycle',
		message: `${from} -> ${to}`,
		level: 'info',
		data: backgroundDurationMs === null ? undefined : { backgroundDurationMs },
	})
	if (backgroundDurationMs !== null) {
		Sentry.setTag('background_duration_bucket', bucketBackgroundDurationMs(backgroundDurationMs))
	}
}

// A structural, minimal shape for React Navigation's state — deliberately not
// importing `NavigationState`/`PartialState` from `@react-navigation/native`, whose
// generic `ParamList` machinery adds nothing here. `onStateChange`'s own state, and
// every nested `route.state` it recurses into, satisfy this shape whether the
// navigator underneath is fully hydrated or still partial.
type NavigationRouteState = {
	index?: number
	routes: ReadonlyArray<{ name: string; state?: NavigationRouteState }>
}

// /Sentry FIELD-4 — the deepest active route, not the root Stack's own screen:
// `RootNavigator`'s state (what the session restore's `topRouteName` reads) is `Main`
// for everything inside an Operation, so Map/Messages/Asset/Profil would otherwise
// all collapse onto one useless value. Recurses into nested navigator state until a
// route carries none of its own.
function getActiveRouteName(state: NavigationRouteState | undefined): string | undefined {
	if (!state) return undefined
	const route = state.routes[state.index ?? state.routes.length - 1]
	if (!route) return undefined
	return route.state ? getActiveRouteName(route.state) : route.name
}

// Called from `NavigationContainer`'s `onStateChange` (App.tsx), alongside the
// `topRouteName` tracking it deliberately leaves untouched — this
// is an orthogonal, deeper reading of the same state for attribution, not a
// replacement. Answers FIELD-4's "no attributable screen" gap:
// a hang or crash now carries which screen it actually happened on. Only the
// route's `name` is read, never its `params` — same rule `setMonitoringUser` above
// follows: a route name is not personal data, a join-link or Operation id inside
// its params would be. A state with no resolvable route name (e.g. `undefined`,
// the very first render before navigation settles) sets nothing, rather than
// stamping a stale/empty tag that would misattribute whatever fires next.
export function recordScreenChange(state: NavigationRouteState | undefined): void {
	if (!sentryDsn() || __DEV__) return
	const screenName = getActiveRouteName(state)
	if (screenName === undefined) return
	Sentry.addBreadcrumb({
		category: 'navigation',
		message: screenName,
		level: 'info',
	})
	Sentry.setTag('screen', screenName)
}
