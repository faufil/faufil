import { useEffect } from 'react'

// Clicking away from an unconfirmed drag cancels it, same dismiss convention as
// the context menus — no mutation fires, the marker reverts (pendingPosition
// stops overriding it) since it just clears local state. Attaching is deferred a
// tick: a drag's trailing mouseup fires a native 'click' right after 'dragend' on
// the same target, which would otherwise immediately dismiss the popup that same
// gesture just opened, before the user ever saw it.
export function useCancelDragOnClick(drag: { pending: unknown; cancel: () => void }) {
	const { pending, cancel } = drag
	useEffect(() => {
		if (!pending) return
		const dismiss = () => cancel()
		const timeout = setTimeout(() => window.addEventListener('click', dismiss), 0)
		return () => {
			clearTimeout(timeout)
			window.removeEventListener('click', dismiss)
		}
	}, [pending, cancel])
}
