import { useEffect } from 'react'

// Escape closes what is open first, wherever the focus is. Listening in the
// capture phase and consuming the key keeps the listeners registered earlier (the
// selection bar) from also acting on that keystroke. An Escape typed inside a dialog
// or a popover is left unconsumed: it is theirs to close on.
export function useEscapeToDismiss(open: boolean, dismiss: () => void) {
	useEffect(() => {
		if (!open) return
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return
			const target = event.target
			if (!(target instanceof Element && target.closest('[role="dialog"], [role="menu"]'))) {
				event.preventDefault()
			}
			dismiss()
		}
		window.addEventListener('keydown', onKeyDown, true)
		return () => window.removeEventListener('keydown', onKeyDown, true)
	}, [open, dismiss])
}
