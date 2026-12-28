import { useRef } from 'react'

// A row press used to call `onClose()` then the target sheet's opener in the
// same tick. `BottomSheet` doesn't unmount immediately (it plays an exit animation), so
// for that window two `Modal`s were mounted at once — refused by iOS/UIKit, wedging the
// modal host so no sheet opened again afterwards. `closeThenOpen` defers the opener until
// `handleDismissed` fires, which a caller wires to its own `BottomSheet`'s `onDismissed` —
// see useAnimatedSheetVisibility for what actually triggers that callback.
export function useDeferredSheetOpen(onClose: () => void) {
	const pendingOpenRef = useRef<(() => void) | null>(null)

	function closeThenOpen(open: () => void) {
		pendingOpenRef.current = open
		onClose()
	}

	function handleDismissed() {
		const open = pendingOpenRef.current
		pendingOpenRef.current = null
		open?.()
	}

	return { closeThenOpen, handleDismissed }
}
