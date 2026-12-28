// « Espace » stays at the right edge of the table's frame when the table scrolls, on its
// row's own background: the card, under the muted tint of the head and the total.
export const PINNED = 'sticky right-0 bg-card'
export const PINNED_TINTED = `${PINNED} bg-linear-to-r from-muted/40 to-muted/40`

export const headCellClass = (key: string) =>
	`px-4 py-3 text-right font-medium${key === 'space' ? ` ${PINNED_TINTED}` : ''}`
