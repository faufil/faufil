import { useEffect, useRef } from 'react'

import { useAppStateActive } from './useAppStateActive'

// /Sentry FIELD-2 — the one mechanism every *periodic* JS timer in this app must
// go through, so the background-safety rule lives in exactly one place instead of being
// hand-rolled (and re-forgotten) at each call site. MapScreen's two timers were gated this
// way already; an audit found five more producers that never got the same treatment, because
// there was no shared helper making it the obvious thing to reach for.
//
// Not gated by `useAppStateActive` alone at each call site: while the Activity isn't
// visible, no vsync ever drains Fabric's mount-item queue, so a tick that still runs just
// piles an identical (or near-identical) state update onto the Java heap until the next
// resume OOMs flushing the backlog (`StyleAnimatedNode.<init>`/`createAnimatedNode` in the
// FIELD-2 stack, but the same shape for any React state update, animated or not).
//
// The network/report path (`usePositionTracking`, `position.report`) is never routed
// through this — that must keep running headless. This helper is for *UI* timers only.
//
// One-shot `setTimeout`s (a toast auto-dismiss, a search debounce, a fetch timeout) are
// NOT periodic producers and do not belong here: they fire once and are done, so there is
// nothing for a background resume to pile up. Leave those as plain `setTimeout`.
//
// `intervalMs: false` disables the timer altogether — no interval, no immediate tick, the
// same "nothing to schedule" shape as react-query's own `refetchInterval: false`. This
// matters beyond convenience: `useLiaisonDurationMs` only has something to count while the
// Liaison actually holds a `changedAt`, and an earlier fix already flagged "a permanently ticking
// interval on a screen that shows nothing" as its own background cost — `false` is how a
// caller keeps that guarantee without hand-rolling a conditional effect around this hook.
export function useIntervalWhenActive(callback: () => void, intervalMs: number | false): void {
	const appActive = useAppStateActive()
	const callbackRef = useRef(callback)
	useEffect(() => {
		callbackRef.current = callback
	}, [callback])

	useEffect(() => {
		if (!appActive || intervalMs === false) return
		// A tick right away, before the next beat: on foreground return the last
		// tick may be up to `intervalMs` stale, and the requirement is exactly
		// this — the self-marker (or whatever this interval drives) must be current
		// from the very first frame back, not lag behind by up to a full beat.
		callbackRef.current()
		const id = setInterval(() => callbackRef.current(), intervalMs)
		return () => clearInterval(id)
	}, [appActive, intervalMs])
}

// The self-rescheduling counterpart, for a timer whose own cadence changes over time
// (the age label's "Il y a Xs" → "Il y a X min" escalation, ticking every second at first then
// relaxing to every ten) — a fixed `setInterval` can't express that, so this takes a
// `computeDelayMs` called before each tick instead of one constant period.
//
// Unlike `useIntervalWhenActive`, this does NOT fire `callback` immediately on becoming
// active: callers of this hook (so far, only ones whose displayed value is recomputed
// fresh on every render rather than cached in the ticked state itself) already show a
// current value the moment the enclosing component next renders — which a transition out
// of background always causes, `useAppStateActive` being backed by React state itself. An
// immediate fire here would double that first render for no visible gain.
//
// `computeDelayMs` returning `false` disables rescheduling — same "nothing to schedule"
// shape as `useIntervalWhenActive`'s `intervalMs: false`, for a caller whose own delay
// function already knows there is nothing to count (`useRelativeTimeLabel` with a null
// `since`, for instance).
export function useTimeoutWhenActive(
	callback: () => void,
	computeDelayMs: () => number | false,
): void {
	const appActive = useAppStateActive()
	const callbackRef = useRef(callback)
	const computeDelayRef = useRef(computeDelayMs)
	useEffect(() => {
		callbackRef.current = callback
	}, [callback])
	useEffect(() => {
		computeDelayRef.current = computeDelayMs
	}, [computeDelayMs])

	// `computeDelayMs`'s live *value* is deliberately read through the ref above, not
	// this dependency array, so a numeric delay changing tick to tick (`since` growing
	// older) never re-arms the scheduler mid-flight. Whether it currently returns
	// `false` at all is a different question — a caller flipping disabled → enabled
	// (`since` going from null to a real Date) needs the scheduler to actually start,
	// which a dependency array keyed only on `appActive` would miss entirely until the
	// next background/foreground cycle. `disabled` below is that narrower signal.
	const disabled = computeDelayMs() === false
	useEffect(() => {
		if (!appActive || disabled) return
		let timeoutId: ReturnType<typeof setTimeout>
		function scheduleNext() {
			const delay = computeDelayRef.current()
			if (delay === false) return
			timeoutId = setTimeout(() => {
				callbackRef.current()
				scheduleNext()
			}, delay)
		}
		scheduleNext()
		return () => clearTimeout(timeoutId)
	}, [appActive, disabled])
}
