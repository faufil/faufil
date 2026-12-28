import { useState } from 'react'

export type SoloMenuSheet = 'absence' | 'extend' | 'end'

// The « ⋯ » menu of a running Sortie and the sheets it leads to. A sheet opens once
// the menu has gone: iOS refuses two `Modal`s at once.
export function useSoloMenuSheets() {
	const [menuOpen, setMenuOpen] = useState(false)
	const [next, setNext] = useState<SoloMenuSheet | null>(null)
	const [open, setOpen] = useState<SoloMenuSheet | null>(null)
	return {
		menuOpen,
		open,
		openMenu: () => setMenuOpen(true),
		closeMenu: () => setMenuOpen(false),
		openFromMenu: (sheet: SoloMenuSheet) => {
			setNext(sheet)
			setMenuOpen(false)
		},
		// The menu can report its dismissal twice (animation callback, then the fallback timer of
		// `useAnimatedSheetVisibility`): the late one must not close the sheet it just opened.
		onMenuDismissed: () => {
			if (!next) return
			setOpen(next)
			setNext(null)
		},
		closeSheet: () => setOpen(null),
	}
}
