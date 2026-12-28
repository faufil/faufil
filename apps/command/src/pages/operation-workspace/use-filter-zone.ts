import { useEffect, useRef, useState } from 'react'

// The Pilotage filter zone, hidden when the panel opens. Opening it
// from « Filtres » puts the cursor in the field; closing it with Escape hands focus back
// to « Filtres ». Hiding never touches the filter itself.
export function useFilterZone() {
	const [open, setOpen] = useState(false)
	const buttonRef = useRef<HTMLButtonElement>(null)
	const inputRef = useRef<HTMLInputElement>(null)
	// Only an explicit opening moves focus: coming back from edit mode with the zone
	// open must not steal it.
	const focusOnOpen = useRef(false)

	useEffect(() => {
		if (!open || !focusOnOpen.current) return
		focusOnOpen.current = false
		inputRef.current?.focus()
	}, [open])

	return {
		open,
		buttonRef,
		inputRef,
		onToggle: () => {
			focusOnOpen.current = !open
			setOpen(!open)
		},
		close: () => {
			setOpen(false)
			buttonRef.current?.focus()
		},
	}
}
