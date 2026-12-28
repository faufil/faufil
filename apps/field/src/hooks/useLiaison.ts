// The Liaison verdict, as React sees it.
//
// `useSyncExternalStore` rather than a context + reducer: the store is fed from outside
// the tree (the native uploader's `onHttp` outcomes, see transistorsoft-provider.ts) and
// from the react-query cache, neither of which can dispatch into a provider. This is the
// canonical shape for exactly that situation.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'

import {
	LIAISON_BANNER_GRACE_MS,
	type LiaisonState,
	liaisonDurationMs,
	resolveLiaison,
	shouldShowLiaisonIndicator,
} from '../lib/liaison'
import { getLiaisonState, subscribeToLiaison } from '../lib/liaison-store'
import { useIntervalWhenActive } from './useIntervalWhenActive'

// How often the "coupé depuis…" duration is recomputed while the Liaison is down. The
// label escalates s → min (@faufil/i18n's duration-label), so a 10s beat is far finer
// than any change it can show — but it keeps the first minute honest, which is the
// window where a crew member is deciding whether to walk twenty metres or worry.
const DURATION_TICK_MS = 10_000

export function useLiaisonState(inOperation: boolean): LiaisonState {
	const raw = useSyncExternalStore(subscribeToLiaison, getLiaisonState, getLiaisonState)
	// Derived during render rather than mirrored into state: the store already
	// guarantees referential stability while the verdict holds (see `reduceLiaison`),
	// so `useMemo` here yields the same object across the GPS cadences that change
	// nothing, and nothing re-renders.
	return useMemo(() => resolveLiaison(raw, inOperation), [raw, inOperation])
}

// How long the current status has held, re-evaluated on a slow beat so the banner's
// duration keeps counting without the store having to tick. Null when nothing has been
// observed yet — the caller must then render no duration at all rather than "0 s".
//
// `active` (default `true`, every existing call site unaffected) gates
// the interval itself as well as what is rendered. App.tsx's RootNavigator
// now owns this hook above MainTabs so the Liaison banner can show on the Login/
// OperationPicker screens too — mounting it there unconditionally would arm this timer
// for the app's entire lifetime instead of only while inside an Operation, widening the
// exact background-render-storm window of Sentry FIELD-2. Passing
// `inOperation` as `active` keeps this hook's actual exposure identical to before: ticking
// only while MainTabs would have owned it, never a moment longer.
export function useLiaisonDurationMs(state: LiaisonState, active = true): number | null {
	const [now, setNow] = useState(() => new Date())
	useEffect(() => {
		// Re-read the clock on the transition itself too, before the next beat:
		// without this, a drop that happens mid-interval is measured against a `now` up
		// to ten seconds stale, and the banner opens on a duration that ran backwards.
		// Gated by `active` for the same reason the periodic tick below
		// is: while inactive nothing is rendering this duration, so no state update
		// should fire for it at all.
		if (!active || !state.changedAt) return
		setNow(new Date())
	}, [state.changedAt, active])

	// Only run a timer while there is something to count (`state.changedAt
	// ? … : false` disables it entirely otherwise) AND while the app is foreground: a
	// permanently ticking interval on a screen that shows nothing — precisely while the
	// Liaison is lost, i.e. FIELD-2's own condition — is exactly the background cost
	// that made the app run out of memory, and an audit found this one had never been
	// gated on `AppState` at all. Also gated by `active`: App.tsx's
	// RootNavigator now mounts this hook above Login/OperationPicker too, so `active`
	// (== `inOperation`) keeps this timer's exposure identical to before — ticking only
	// while inside an Operation, never a moment longer.
	useIntervalWhenActive(
		() => setNow(new Date()),
		active && state.changedAt ? DURATION_TICK_MS : false,
	)

	// Recomputed on every render (cheap subtraction) so a status change is reflected
	// immediately rather than at the next tick.
	return liaisonDurationMs(state, now)
}

// Whether the cross-tab banner should actually be shown, damped so a hole under
// fifteen seconds never opens it. The verdict itself (`state.status`, read undamped by
// the transmission pill) never changes; only this hook's own output lags behind it
// on the way down, and never on the way up — a real `setTimeout` armed on the
// transition to `lost`, not `useLiaisonDurationMs`'s 10s beat above, which is too
// coarse for a 15s threshold (it would open the banner as late as 25s).
//
// Deliberately NOT given the `active`/`inOperation` gate `useLiaisonDurationMs`
// got above: this hook's whole output is what App.tsx's RootNavigator uses to decide
// whether the banner renders *at all*, including on the Login/OperationPicker screens
// this ticket's own acceptance criteria require it to cover — gating it off outside an
// Operation would silence the banner exactly where a crew member starting the app
// offline most needs to see it. Safe to leave unconditioned unlike the periodic
// `setInterval` above: this is a one-shot `setTimeout` (armed once on the transition to
// `lost`, cleared on any other state), the exact class the FIELD-2 audit explicitly
// carves out ("les `setTimeout` one-shot... ne sont pas des producteurs périodiques") —
// it cannot accumulate the way a beat that re-fires every 10s for hours can.
export function useLiaisonBannerVisible(state: LiaisonState): boolean {
	const [visible, setVisible] = useState(false)

	useEffect(() => {
		if (state.status !== 'lost') {
			setVisible(false)
			return
		}
		// `state.changedAt` when it has one, but a state can be `lost` with a null
		// `changedAt` (the out-of-Operation projection in `resolveLiaison`, when the
		// transport never explicitly transitioned): in that case the grace delay
		// starts from *now*, the moment the loss is actually observed, rather than
		// opening the banner immediately.
		const lostSince = state.changedAt ?? new Date()
		const now = new Date()
		if (shouldShowLiaisonIndicator(state.status, lostSince, now)) {
			setVisible(true)
			return
		}
		const remainingMs = LIAISON_BANNER_GRACE_MS - (now.getTime() - lostSince.getTime())
		const timer = setTimeout(() => setVisible(true), Math.max(0, remainingMs))
		return () => clearTimeout(timer)
		// `state.changedAt` (not the whole `state`) is what actually marks a fresh
		// transition — a re-render carrying the same `lost` status and the same
		// `changedAt` must not re-arm the timer.
	}, [state.status, state.changedAt])

	return visible
}
