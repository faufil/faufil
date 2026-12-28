import { useEffect, useRef, useState } from 'react'
import { Animated, Easing } from 'react-native'

const ANIMATION_MS = 180

// Extracted from BottomSheet: the mount/close mechanic behind its slide-in/out
// entrance. Closing used to unmount only from the animation's own `finished` callback,
// which is native-driver-delivered and can simply never arrive if the UI thread is
// wedged (two `Modal`s briefly presented at once is exactly that — see
// AccountAndDataSheet's `useDeferredSheetOpen`) — a real device symptom described as
// "the sheet and its scrim stay mounted forever". `settled` guards against both the
// animation callback and the same-duration fallback timer firing twice.
export function useAnimatedSheetVisibility(visible: boolean, onDismissed?: () => void) {
	const [mounted, setMounted] = useState(visible)
	const progress = useRef(new Animated.Value(visible ? 1 : 0)).current
	// Read through a ref rather than added as an effect dependency below: `onDismissed` is
	// typically a fresh inline closure on every render, and re-running the closing effect
	// on every render (rather than only when `visible`/`progress` actually change) would
	// restart the fallback timer below each time, so it could never elapse.
	const onDismissedRef = useRef(onDismissed)
	useEffect(() => {
		onDismissedRef.current = onDismissed
	}, [onDismissed])

	useEffect(() => {
		if (visible) {
			setMounted(true)
			Animated.timing(progress, {
				toValue: 1,
				duration: ANIMATION_MS,
				easing: Easing.out(Easing.cubic),
				useNativeDriver: true,
			}).start()
			return
		}

		let settled = false
		function finishClosing() {
			if (settled) return
			settled = true
			setMounted(false)
			onDismissedRef.current?.()
		}

		Animated.timing(progress, {
			toValue: 0,
			duration: ANIMATION_MS,
			easing: Easing.out(Easing.cubic),
			useNativeDriver: true,
		}).start(({ finished }) => {
			if (finished) finishClosing()
		})

		// Same-duration fallback: guarantees this sheet still unmounts once its close was
		// requested, independent of whether the animation ever calls back. Cleared if
		// `visible` flips back to true before it fires (reopening, not an interruption).
		const fallback = setTimeout(finishClosing, ANIMATION_MS)
		return () => clearTimeout(fallback)
	}, [visible, progress])

	return { mounted, progress }
}
