import { cn } from '@/lib/utils'

import { cardFillClasses } from './asset-row-card-fill'

export function rowCardClass(state: {
	isTemporary: boolean
	selected: boolean
	editMode: boolean
	isOver: boolean
	hovered: boolean | undefined
}) {
	return cn(
		'overflow-hidden rounded-lg border transition-colors',
		// A temporary Moyen on `--muted`, a real one on `--card`; selected: pale green, `--primary` border.
		state.isTemporary ? 'border-transparent' : 'border-border/70',
		cardFillClasses(state.selected ? 'selected' : state.isTemporary ? 'temporary' : 'plain', state),
		state.selected && 'border-primary',
		'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue-600', // Keyboard focus
		state.isOver && 'ring-2 ring-ring',
	)
}

export function rowBodyClass(state: {
	editMode: boolean
	expanded: boolean
	dragging: boolean
	alarm: boolean
	hovered: boolean | undefined
}) {
	return cn(
		'group/row relative flex items-start gap-2 py-1.5 pr-2 pl-3 transition-[opacity,background-color]',
		!state.editMode && 'cursor-pointer',
		// Flat bottom while expanded so this row joins the crew panel below into one card.
		state.expanded ? 'rounded-t-lg rounded-b-none' : 'rounded-md',
		state.alarm && cardFillClasses('alarm', state),
		state.dragging && 'opacity-40', // Left behind while its lifted copy follows the pointer
	)
}
