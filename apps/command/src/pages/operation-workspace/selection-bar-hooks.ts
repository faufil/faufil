import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

const BAR_INSET = 32 // The bar's `max-w-[calc(100%-2rem)]`

const outerWidth = (el: Element) => {
	const style = getComputedStyle(el)
	const margins = Number.parseFloat(style.marginLeft) + Number.parseFloat(style.marginRight)
	return el.getBoundingClientRect().width + (margins || 0)
}
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

// What leaves the selection bar for « ⋯ », in this order, when it would not hold on one line:
// « Mesurer » and « Zone d'accès », then « Annuler la destination » and « Cadrer », then
// « Statut ». Each group's buttons carry `data-bar-fit="<group>"`.
export const BAR_FOLDS = ['measure', 'locate', 'status'] as const
export type BarFold = (typeof BAR_FOLDS)[number]

// How many groups of BAR_FOLDS go into « ⋯ ». A group's width is kept from the last time it
// was shown, so it comes back when the map is wide enough again.
export function useBarFit(bar: RefObject<HTMLElement | null>, shown: boolean): number {
	const [folded, setFolded] = useState(0)
	const widths = useRef(new Map<string, number>())
	const check = useCallback(() => {
		const el = bar.current
		const room = el?.parentElement?.clientWidth
		if (!el || !room) return
		const style = getComputedStyle(el)
		const gap = Number.parseFloat(style.columnGap) || 0
		const groupOf = (child: Element) =>
			child instanceof HTMLElement ? child.dataset.barFit : undefined
		const children = [...el.children]
		for (const group of BAR_FOLDS) {
			const inline = children.filter((child) => groupOf(child) === group).map(outerWidth)
			if (inline.length > 0) widths.current.set(group, sum(inline) + gap * inline.length)
		}
		const base = children.filter((child) => !groupOf(child)).map(outerWidth)
		const padding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
		const fixed = sum(base) + gap * Math.max(0, base.length - 1) + (padding || 0)
		const needed = (count: number) =>
			fixed + sum(BAR_FOLDS.slice(count).map((group) => widths.current.get(group) ?? 0))
		let count = 0
		while (count < BAR_FOLDS.length && needed(count) > room - BAR_INSET) count++
		setFolded(count)
	}, [bar])
	// After every render: a count or a label can change the bar's width.
	useLayoutEffect(() => check())
	useEffect(() => {
		const parent = shown ? bar.current?.parentElement : null
		if (!parent || typeof ResizeObserver === 'undefined') return
		const observer = new ResizeObserver(check)
		observer.observe(parent)
		return () => observer.disconnect()
	}, [bar, check, shown])
	return folded
}

// Escape empties the selection. Left alone when something else already consumed the
// key (an open dialog or menu) or when the user is typing in a field.
export function useEscapeClearsSelection(hasSelection: boolean, onClearSelection: () => void) {
	useEffect(() => {
		if (!hasSelection) return
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || event.defaultPrevented) return
			const target = event.target
			if (
				target instanceof HTMLElement &&
				// A checked box of the list keeps focus: it is not a field being typed in.
				target.closest('input:not([type="checkbox"]), textarea, [role$="dialog"], [role="menu"]')
			)
				return
			onClearSelection()
		}
		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [hasSelection, onClearSelection])
}
