// The panel of the map tabs on a phone sits at one of three heights. Pure, so
// the gesture, the handle and the map's inset read the same numbers.

export const SHEET_HEIGHTS = ['low', 'medium', 'high'] as const
export type SheetHeight = (typeof SHEET_HEIGHTS)[number]

/** The low height, in px: the handle and the panel's title. */
export const SHEET_LOW_PX = 118
// At the high height a strip of map stays visible above the panel, as in the mockup.
const HIGH_GAP_PX = 12
// Released faster than this (px per ms), the panel goes on to the next height.
const SWIPE_PX_PER_MS = 0.5
const SWIPE_WINDOW_MS = 100

/** The CSS height of the panel, relative to the area above the bottom bar. */
export const SHEET_CSS_HEIGHT: Record<SheetHeight, string> = {
	low: `${SHEET_LOW_PX}px`,
	medium: '50%',
	high: `calc(100% - ${HIGH_GAP_PX}px)`,
}

/** The same heights in pixels, for an area `areaPx` tall. */
export function sheetPx(height: SheetHeight, areaPx: number): number {
	if (height === 'low') return SHEET_LOW_PX
	return height === 'medium' ? Math.round(areaPx / 2) : areaPx - HIGH_GAP_PX
}

export function clampSheetPx(px: number, areaPx: number): number {
	return Math.max(SHEET_LOW_PX, Math.min(px, sheetPx('high', areaPx)))
}

/**
 * Where a released panel goes: the nearest height, or after a quick swipe the next height in its
 * direction (`velocity` > 0 is upward).
 */
export function settleSheet({
	px,
	velocity,
	areaPx,
}: {
	px: number
	velocity: number
	areaPx: number
}): SheetHeight {
	const heights = SHEET_HEIGHTS.map((height) => ({ height, px: sheetPx(height, areaPx) }))
	if (velocity >= SWIPE_PX_PER_MS) {
		return (heights.find((h) => h.px > px) ?? heights[heights.length - 1]).height
	}
	if (velocity <= -SWIPE_PX_PER_MS) {
		return ([...heights].reverse().find((h) => h.px < px) ?? heights[0]).height
	}
	const distance = (h: { px: number }) => Math.abs(h.px - px)
	return heights.reduce((best, h) => (distance(h) < distance(best) ? h : best)).height
}

export type DragSample = { y: number; t: number }

/** Upward speed in px per ms over the last samples of a drag. */
export function swipeVelocity(samples: readonly DragSample[]): number {
	const last = samples[samples.length - 1]
	if (!last) return 0
	const first = samples.find((s) => last.t - s.t <= SWIPE_WINDOW_MS) ?? last
	return last.t === first.t ? 0 : (first.y - last.y) / (last.t - first.t)
}

/** A tap on the handle. */
export function nextSheetHeight(height: SheetHeight): SheetHeight {
	return SHEET_HEIGHTS[(SHEET_HEIGHTS.indexOf(height) + 1) % SHEET_HEIGHTS.length]
}

/**
 * The part of the map the panel covers. At the high height the map is hidden: « Localiser » then
 * brings the panel back to medium (`use-phone-sheet.ts`), so the map is framed for that height.
 */
export function mapBottomInset(height: SheetHeight, areaPx: number): number {
	return sheetPx(height === 'high' ? 'medium' : height, areaPx)
}
