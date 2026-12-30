import { ALARM_CARD_CLASS } from './asset-row-chips'

// Each fill of a Moyen card with its hover step, as literal classes: the pointer over the card
// (`hover:`) or over its marker on the map (`hovered`) darkens it one step. No ring, outline or
// shadow. Editing has no hover fill: the drop target's ring says where a Moyen goes.
const FILLS = {
	selected: ['bg-primary-50 dark:bg-primary-500/15', 'hover:bg-primary-100', 'bg-primary-100'],
	temporary: [
		'bg-muted',
		'hover:bg-warm-200 dark:hover:bg-warm-700',
		'bg-warm-200 dark:bg-warm-700',
	],
	plain: ['bg-card', 'hover:bg-muted', 'bg-muted'],
	// An Alerte's flat red (never faded), a little darker on hover.
	alarm: [
		ALARM_CARD_CLASS,
		'hover:bg-[color-mix(in_oklab,var(--red-500)_12%,var(--red-100))] dark:hover:bg-[color-mix(in_oklab,var(--red-500)_22%,var(--card))]',
		'bg-[color-mix(in_oklab,var(--red-500)_12%,var(--red-100))] dark:bg-[color-mix(in_oklab,var(--red-500)_22%,var(--card))]',
	],
} as const

export type CardFill = keyof typeof FILLS

export function cardFillClasses(
	fill: CardFill,
	state: { editMode: boolean; hovered: boolean | undefined },
): string[] {
	const [rest, onPointer, onMarker] = FILLS[fill]
	if (state.editMode) return [rest]
	return state.hovered ? [rest, onPointer, onMarker] : [rest, onPointer]
}
