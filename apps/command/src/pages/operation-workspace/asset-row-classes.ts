import { cn } from '@/lib/utils'

import { ALARM_CARD_CLASS } from './asset-row-chips'

export function rowCardClass(state: {
	isTemporary: boolean
	selected: boolean
	isOver: boolean
	hovered: boolean | undefined
}) {
	return cn(
		'overflow-hidden rounded-lg border transition-all',
		// `--muted` for a temporary (personal) Moyen, `--card`
		// for a real one; a selected card takes the `--primary` border regardless
		// of which fill it started from.
		state.isTemporary ? 'border-transparent bg-muted' : 'border-border/70 bg-card',
		state.selected && 'border-primary',
		state.isOver && 'ring-2 ring-ring',
		state.hovered && 'ring-1 ring-primary/60 bg-accent/30',
	)
}

export function rowBodyClass(state: {
	editMode: boolean
	expanded: boolean
	faded: boolean | undefined
	alarm: boolean
}) {
	return cn(
		// `relative` anchors the status band; line 1 anchors the hover actions.
		'group/row relative flex items-start gap-2 py-1.5 pr-2 pl-3 transition-opacity',
		!state.editMode && 'cursor-pointer',
		// Flat bottom while expanded so this row visually joins the crew panel
		// below into one continuous card.
		state.expanded ? 'rounded-t-lg rounded-b-none' : 'rounded-md',
		state.faded ? 'opacity-40' : state.alarm && ALARM_CARD_CLASS,
	)
}
