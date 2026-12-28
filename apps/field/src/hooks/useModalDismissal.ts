import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'

// Upper bound on waiting for iOS to report the `Modal` gone. 500 ms was enough for the photo
// library to open 6 times out of 6 on the simulator.
export const MODAL_DISMISS_FALLBACK_MS = 500

// On iPhone, « Choisir une photo » closed the menu and the photo library did not open:
// `onDismissed` ran while the sheet's `Modal` was still being dismissed, and UIKit refuses to
// present anything (photo library, camera, document picker, another sheet) over it.
//
// Call `onClosed` once the sheet has stopped presenting its `Modal`. On iOS, `waiting` then
// says to keep the `Modal` mounted (hidden) until its `onDismiss`, wired to `onModalDismiss`,
// or the fallback timer (a native callback can go missing); only then does
// `onDismissed` run, once. On Android, `onDismissed` runs at `onClosed`, as before.
export function useModalDismissal(visible: boolean, onDismissed?: () => void) {
	const [waiting, setWaiting] = useState(false)
	const onDismissedRef = useRef(onDismissed)
	useEffect(() => {
		onDismissedRef.current = onDismissed
	}, [onDismissed])
	const pending = useRef<{ finish: () => void; cancel: () => void } | null>(null)
	// Read at render, not in `onClosed`: that runs from an animation callback, which can land
	// after a Jest test has torn its environment down, and `Platform` is gone by then.
	const isIosRef = useRef(Platform.OS === 'ios')
	isIosRef.current = Platform.OS === 'ios'

	const onClosed = useCallback(() => {
		if (!isIosRef.current) {
			onDismissedRef.current?.()
			return
		}
		pending.current?.cancel()
		const timer = setTimeout(() => finish(), MODAL_DISMISS_FALLBACK_MS)
		const cancel = () => {
			clearTimeout(timer)
			pending.current = null
		}
		function finish() {
			cancel()
			setWaiting(false)
			onDismissedRef.current?.()
		}
		pending.current = { finish, cancel }
		setWaiting(true)
	}, [])

	// Reopened before iOS reported the dismissal: that close never finishes.
	useEffect(() => {
		if (!visible) return
		pending.current?.cancel()
		setWaiting(false)
	}, [visible])
	useEffect(() => () => pending.current?.cancel(), [])

	const onModalDismiss = useCallback(() => pending.current?.finish(), [])

	return { waiting, onClosed, onModalDismiss }
}
