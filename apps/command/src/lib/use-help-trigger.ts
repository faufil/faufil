import type { KeyboardEvent, SyntheticEvent } from 'react'

// The "?" opens on click, tap, Enter or Space, never on hover nor on
// focus alone. Opening on focus trapped the keyboard: Tab landed inside the
// panel, and Escape gave focus back to the "?", which reopened it. Radix's own
// PopoverTrigger already toggles on click, and a <button> turns Enter and Space into a
// click, so the Popover stays uncontrolled.
//
// These handlers only keep the "?" a distinct target when it sits inside a clickable
// row, card or menu item: its click and its Enter/Space keydown must not reach the
// ancestor's own activation handler.
function stopPropagation(event: SyntheticEvent) {
	event.stopPropagation()
}

function stopActivationKeys(event: KeyboardEvent) {
	if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
}

export const helpTriggerProps = {
	onClick: stopPropagation,
	onKeyDown: stopActivationKeys,
}
