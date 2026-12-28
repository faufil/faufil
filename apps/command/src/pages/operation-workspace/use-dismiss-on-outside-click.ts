import { useEffect } from 'react'

// A window-level listener (rather than the menu's own onClick) so switching to
// another sidebar tab, a click outside the menu's subtree entirely, also
// dismisses it, as clicks within the map itself do. `active` is whatever
// the caller's menu/popup renders on (its state object, or `null`/`undefined`
// while closed) — this hook only cares whether it's truthy, not its shape.
export function useDismissOnOutsideClick(active: unknown, onDismiss: () => void) {
	useEffect(() => {
		if (!active) return
		window.addEventListener('click', onDismiss)
		return () => window.removeEventListener('click', onDismiss)
	}, [active, onDismiss])
}
