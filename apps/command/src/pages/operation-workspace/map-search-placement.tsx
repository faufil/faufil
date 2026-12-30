import { Search } from 'lucide-react'
import {
	type CSSProperties,
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useRef,
	useState,
} from 'react'
import { useTranslation } from 'react-i18next'

// The map search is a button after the top-left buttons (Affichage at 16px, Calques
// at 60px, 36px wide, map-display/map-display-panel.tsx, map-layers-popover.tsx; Mesurer at 104px
// when offered, map-measure/), at every width. A click opens the field in its place, stretching
// right up to 22rem and never over maplibre's zoom control (top-right, 10px margin, 29px wide).
// Below 12rem of free strip before the zoom, it opens across the top of the map instead. The
// threshold follows the map's own width, not the window's. Choosing a result, a click elsewhere
// or Escape (after a first one that clears the text, MapSearchBar) folds it back.

export const MAP_SEARCH_LEFT_GUTTER_PX = 104
export const MAP_SEARCH_LEFT_GUTTER_BESIDE_MEASURE_PX = 148
export const MAP_SEARCH_RIGHT_GUTTER_PX = 48
const MAX_WIDTH = '22rem'
const MIN_WIDTH_PX = 192 // 12rem at the 16px root size the app never changes

/** Where the open field goes: after the buttons, or across the top of the map. */
export type MapSearchMode = 'beside' | 'across'

export function mapSearchMode(mapWidth: number, left = MAP_SEARCH_LEFT_GUTTER_PX): MapSearchMode {
	return mapWidth - left - MAP_SEARCH_RIGHT_GUTTER_PX < MIN_WIDTH_PX ? 'across' : 'beside'
}

// Folded: the button alone. Open beside the buttons: up to 22rem, short of the zoom. Open across
// the map: the classes place it.
function rootStyle(open: boolean, across: boolean, left: number): CSSProperties | undefined {
	if (across) return undefined
	if (!open) return { left }
	return {
		left,
		width: `min(${MAX_WIDTH}, calc(100% - ${left + MAP_SEARCH_RIGHT_GUTTER_PX}px))`,
	}
}

// The root stays the same element open or folded, so its parent (the map) stays observed.
function useParentWidth(ref: RefObject<HTMLElement | null>): number | null {
	const [width, setWidth] = useState<number | null>(null)
	useEffect(() => {
		const parent = ref.current?.parentElement
		if (!parent) return
		setWidth(parent.getBoundingClientRect().width)
		const observer = new ResizeObserver((entries) => {
			const entry = entries[0]
			if (entry) setWidth(entry.contentRect.width)
		})
		observer.observe(parent)
		return () => observer.disconnect()
	}, [ref])
	return width
}

export function MapSearchPlacement({
	children,
	besideMeasure = false,
}: {
	/** The open field; `fold` folds it back, for a chosen result. */
	children: (fold: () => void) => ReactNode
	besideMeasure?: boolean
}) {
	const { t } = useTranslation()
	const rootRef = useRef<HTMLDivElement>(null)
	const searchButtonRef = useRef<HTMLButtonElement>(null)
	const mapWidth = useParentWidth(rootRef)
	const [open, setOpen] = useState(false)
	const fold = useCallback(() => setOpen(false), [])
	const left = besideMeasure ? MAP_SEARCH_LEFT_GUTTER_BESIDE_MEASURE_PX : MAP_SEARCH_LEFT_GUTTER_PX
	// Before the first measure (and in JSDOM, where layout is 0) open beside the buttons.
	const across = open && mapWidth !== null && mapSearchMode(mapWidth, left) === 'across'

	useEffect(() => {
		if (!open) return
		rootRef.current?.querySelector('input')?.focus()
		function onPointerDown(event: MouseEvent) {
			if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
		}
		window.addEventListener('mousedown', onPointerDown)
		return () => window.removeEventListener('mousedown', onPointerDown)
	}, [open])

	return (
		<div
			ref={rootRef}
			className={across ? 'absolute inset-x-4 top-4 z-50' : 'absolute top-4 z-40'}
			style={rootStyle(open, across, left)}
			onKeyDown={(event) => {
				// Ignore an Escape from a portal opened inside (it bubbles through React,
				// not the DOM), and one that only cleared a typed query: React hasn't
				// re-rendered yet, so the input still holds what MapSearchBar cleared.
				if (!open || event.key !== 'Escape') return
				if (!event.currentTarget.contains(event.target as Node)) return
				if (event.target instanceof HTMLInputElement && event.target.value !== '') return
				setOpen(false)
				// The button mounts on the next render; give it the focus back.
				requestAnimationFrame(() => searchButtonRef.current?.focus())
			}}
		>
			{open ? (
				children(fold)
			) : (
				<button
					ref={searchButtonRef}
					type="button"
					aria-label={t('workspace.mapSearch.open')}
					title={t('workspace.mapSearch.open')}
					className="flex size-9 items-center justify-center rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 hover:bg-accent"
					onClick={() => setOpen(true)}
				>
					<Search className="size-4" />
				</button>
			)}
		</div>
	)
}
