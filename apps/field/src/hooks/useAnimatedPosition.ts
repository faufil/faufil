import { useEffect, useRef, useState } from 'react'
import { Animated, Easing } from 'react-native'

import { useAppStateActive } from './useAppStateActive'

export interface LatLon {
	lat: number
	lon: number
}

// Real terrain feedback: the self-marker jumped straight to each new
// GPS reading with no interpolation, a visible "teleport" rather than motion.
// Fast enough (~100ms) not to read as latency — distinct from the
// bearing smoothing (a per-reading exponential ease toward a *target value*,
// re-applied on every reading, not a real-time animation): this is a genuine
// time-based tween toward whatever the latest target is.
const POSITION_ANIMATION_DURATION_MS = 100

// Animates `target` transitions over `POSITION_ANIMATION_DURATION_MS` via
// React Native's own `Animated` (no new dependency — `react-native-reanimated`
// isn't installed in this app) instead of snapping straight to each new
// value. Renders the first target immediately (nothing to ease from yet). A
// target arriving before the current tween finishes redirects smoothly from
// wherever it currently sits: calling `Animated.timing(...).start()` again on
// a value mid-flight is itself what stops the running animation and starts
// the new one from its current position, rather than stacking a queue of
// animations or restarting from the old one — no manual bookkeeping needed
// for that part.
export function useAnimatedPosition(target: LatLon | null): LatLon | null {
	const latValue = useRef(new Animated.Value(target?.lat ?? 0)).current
	const lonValue = useRef(new Animated.Value(target?.lon ?? 0)).current
	const hasRenderedTargetRef = useRef(target !== null)
	const [displayed, setDisplayed] = useState<LatLon | null>(target)
	// /Sentry FIELD-2 — every background GPS fix used to restart a real tween, its
	// `addListener` re-rendering MapScreen on every frame for a marker nobody can see.
	const appActive = useAppStateActive()
	// The screen holds its last reading while backgrounded, so the current one
	// arrives with the return: show it in that render and snap to it, no tween.
	const wasActiveRef = useRef(appActive)
	const resumed = appActive && !wasActiveRef.current

	useEffect(() => {
		const latSubscription = latValue.addListener(({ value }) => {
			setDisplayed((previous) => (previous ? { ...previous, lat: value } : previous))
		})
		const lonSubscription = lonValue.addListener(({ value }) => {
			setDisplayed((previous) => (previous ? { ...previous, lon: value } : previous))
		})
		return () => {
			latValue.removeListener(latSubscription)
			lonValue.removeListener(lonSubscription)
		}
	}, [latValue, lonValue])

	useEffect(() => {
		const justResumed = appActive && !wasActiveRef.current
		wasActiveRef.current = appActive
		if (!target) {
			hasRenderedTargetRef.current = false
			setDisplayed(null)
			return
		}
		// /Sentry FIELD-2 — while backgrounded, snap instead of tweening: no
		// interpolation plays unseen, and no per-frame `addListener` re-render.
		if (!hasRenderedTargetRef.current || !appActive || justResumed) {
			hasRenderedTargetRef.current = true
			latValue.setValue(target.lat)
			lonValue.setValue(target.lon)
			setDisplayed(target)
			return
		}
		const animationOptions = {
			duration: POSITION_ANIMATION_DURATION_MS,
			easing: Easing.linear,
			useNativeDriver: false,
		}
		const latAnimation = Animated.timing(latValue, { ...animationOptions, toValue: target.lat })
		const lonAnimation = Animated.timing(lonValue, { ...animationOptions, toValue: target.lon })
		latAnimation.start()
		lonAnimation.start()

		// Stops any still-running tween on unmount (or before the next target's
		// own animation starts) — otherwise its requestAnimationFrame loop keeps
		// ticking after the component using this hook is gone.
		return () => {
			latAnimation.stop()
			lonAnimation.stop()
		}
	}, [target, latValue, lonValue, appActive])

	return resumed ? target : displayed
}
