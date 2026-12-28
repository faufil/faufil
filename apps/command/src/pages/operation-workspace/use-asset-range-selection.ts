import type { KeyboardEvent, MouseEvent } from 'react'
import { useRef } from 'react'

import { type SelectGesture, isSelectAllShortcut, rangeSelection } from './selection-gestures'

// The panel's grouped gestures. The anchor is the last Moyen
// checked or unchecked by a plain click; Maj + clic adds the whole range from it,
// Ctrl/Cmd + A (focus in the panel, not in a text field) adds every Moyen shown.
// React bubbles events through portals: a menu or a window opened from a card is not
// the panel, hence the `contains` checks.
export function useAssetRangeSelection({
	displayedIds,
	enabled,
	onToggleSelect,
	onAddToSelection,
}: {
	// The Moyens the panel shows, in order (`displayedAssetOrder`).
	displayedIds: readonly string[]
	// Off in edit mode, where a click drags instead of selecting.
	enabled: boolean
	onToggleSelect: (assetId: string) => void
	onAddToSelection?: (assetIds: readonly string[]) => void
}) {
	const anchorRef = useRef<string | null>(null)

	function select(assetId: string, gesture?: SelectGesture) {
		if (gesture?.shiftKey && onAddToSelection) {
			const range = rangeSelection(displayedIds, anchorRef.current, assetId)
			if (range) {
				onAddToSelection(range)
				return
			}
		}
		anchorRef.current = assetId
		onToggleSelect(assetId)
	}

	const panelProps = {
		// Focusable, so a click anywhere in the panel puts the focus there for Ctrl + A.
		tabIndex: -1,
		onKeyDown(event: KeyboardEvent) {
			if (!enabled || !onAddToSelection || !inPanel(event) || !isSelectAllShortcut(event)) return
			event.preventDefault()
			onAddToSelection(displayedIds)
		},
		// Maj + clic would otherwise extend the page's text selection across the cards.
		onMouseDown(event: MouseEvent) {
			if (!enabled || !event.shiftKey || !inPanel(event)) return
			if (!(event.target as Element).closest('input, textarea')) {
				event.preventDefault()
			}
		},
	}

	return { select, panelProps }
}

function inPanel(event: { currentTarget: EventTarget; target: EventTarget }) {
	return (event.currentTarget as Node).contains(event.target as Node)
}
