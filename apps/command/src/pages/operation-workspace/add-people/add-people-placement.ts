import { type RefObject, useLayoutEffect, useState } from 'react'

export const ADD_PEOPLE_WIDTH = 420

// Pilotage opens the window beside the panel, over the map; Paramètres > Participants
// opens it under its button, aligned on the button's right edge.
export type AddPeoplePlacement = 'beside' | 'below'

export interface WindowBox {
	left: number
	top: number
	maxHeight: number
}

const MARGIN = 8

export function placeWindow(
	rect: Pick<DOMRect, 'top' | 'right' | 'bottom'>,
	placement: AddPeoplePlacement,
	viewport: { width: number; height: number },
): WindowBox {
	const wanted = placement === 'beside' ? rect.right + MARGIN : rect.right - ADD_PEOPLE_WIDTH
	const left = Math.max(MARGIN, Math.min(wanted, viewport.width - ADD_PEOPLE_WIDTH - MARGIN))
	const top = placement === 'beside' ? rect.top + MARGIN : rect.bottom + MARGIN
	return { left, top, maxHeight: viewport.height - top - 2 * MARGIN }
}

export function useWindowPlacement(
	anchorRef: RefObject<HTMLElement | null>,
	placement: AddPeoplePlacement,
) {
	const [style, setStyle] = useState<WindowBox>()
	useLayoutEffect(() => {
		function place() {
			const rect = anchorRef.current?.getBoundingClientRect()
			if (!rect) return
			setStyle(
				placeWindow(rect, placement, { width: window.innerWidth, height: window.innerHeight }),
			)
		}
		place()
		window.addEventListener('resize', place)
		return () => window.removeEventListener('resize', place)
	}, [anchorRef, placement])
	return style
}
