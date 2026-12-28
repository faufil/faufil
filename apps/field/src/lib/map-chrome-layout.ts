import { MAP_CONTROL_SIZE_PX } from './map-layout'

// Where the map's floating controls sit, in one place, so the rule that matters
// most is provable without a device: the SOS button never moves and nothing covers it.
// Values from docs/design-refs/1648-carte-terrain (planches 2, 4, 25, 26, 27).

export interface Rect {
	x: number
	y: number
	width: number
	height: number
}

export const MAP_EDGE_PX = 12
// The top row: the Operation's name on the left, the SOS on the right.
export const MAP_TOP_ROW_HEIGHT_PX = 52
export const SOS_BUTTON_WIDTH_PX = 76
const TOP_ROW_BELOW_STATUS_BAR_PX = 6
// Under the top row: the floating cards, then the left column of round controls.
const CARDS_GAP_PX = 8
const CONTROLS_BELOW_CARDS_PX = 12
export const MAP_CONTROL_GAP_PX = 8
// The bottom row (POI, solo, me localiser), then the scale bar 8 px under the « + ».
export const MAP_BOTTOM_ROW_PX = 34
export const MAP_SCALE_BAR_HEIGHT_PX = 22
export const MAP_SCALE_BAR_BOTTOM_PX = 4
// Messages passagers and the locating pill: just above the bottom row.
export const MAP_MESSAGES_BOTTOM_PX = MAP_BOTTOM_ROW_PX + MAP_CONTROL_SIZE_PX + 12

export function mapTopRowTop(safeTop: number): number {
	return safeTop + TOP_ROW_BELOW_STATUS_BAR_PX
}

// Depends on the safe area and the screen width, nothing else: no destination, banner,
// navigation or Sortie en solo can shift it.
export function sosButtonFrame(safeTop: number, width: number): Rect {
	return {
		x: width - MAP_EDGE_PX - SOS_BUTTON_WIDTH_PX,
		y: mapTopRowTop(safeTop),
		width: SOS_BUTTON_WIDTH_PX,
		height: MAP_TOP_ROW_HEIGHT_PX,
	}
}

export function mapCardsTop(safeTop: number): number {
	return mapTopRowTop(safeTop) + MAP_TOP_ROW_HEIGHT_PX + CARDS_GAP_PX
}

// Top of the left control column, below whatever cards are showing (0 = none).
export function mapControlsTop(safeTop: number, cardsHeight: number): number {
	return cardsHeight > 0
		? mapCardsTop(safeTop) + cardsHeight + CONTROLS_BELOW_CARDS_PX
		: mapCardsTop(safeTop)
}

export interface MapChromeInput {
	// The map area, from the top of the screen to the top of whatever sits under the map
	// (banners, Sortie en solo card, tab bar).
	width: number
	mapHeight: number
	safeTop: number
	cardsHeight: number
	sosEnabled: boolean
	// Width of « Partir en solo » when shown (its label decides it).
	soloStartWidth: number | null
}

// Every floating element's frame, named. Mirrors the styles that place them.
export function mapChromeRects(input: MapChromeInput): Record<string, Rect> {
	const { width, mapHeight, safeTop, cardsHeight, sosEnabled, soloStartWidth } = input
	const size = MAP_CONTROL_SIZE_PX
	const controlsTop = mapControlsTop(safeTop, cardsHeight)
	const bottomRowY = mapHeight - MAP_BOTTOM_ROW_PX - size
	const nameRight = sosEnabled ? MAP_EDGE_PX * 2 + SOS_BUTTON_WIDTH_PX : MAP_EDGE_PX
	const rects: Record<string, Rect> = {
		operationName: {
			x: MAP_EDGE_PX,
			y: mapTopRowTop(safeTop),
			width: width - MAP_EDGE_PX - nameRight,
			height: MAP_TOP_ROW_HEIGHT_PX,
		},
		mapDisplay: { x: MAP_EDGE_PX, y: controlsTop, width: size, height: size },
		search: {
			x: MAP_EDGE_PX,
			y: controlsTop + size + MAP_CONTROL_GAP_PX,
			width: size,
			height: size,
		},
		navigationToggle: { x: width - MAP_EDGE_PX - size, y: controlsTop, width: size, height: size },
		addPoi: { x: MAP_EDGE_PX, y: bottomRowY, width: size, height: size },
		centerOnMe: { x: width - MAP_EDGE_PX - size, y: bottomRowY, width: size, height: size },
	}
	if (cardsHeight > 0) {
		rects.cards = {
			x: MAP_EDGE_PX,
			y: mapCardsTop(safeTop),
			width: width - MAP_EDGE_PX * 2,
			height: cardsHeight,
		}
	}
	if (soloStartWidth !== null) {
		rects.soloStart = {
			x: (width - soloStartWidth) / 2,
			y: bottomRowY,
			width: soloStartWidth,
			height: size,
		}
	}
	if (sosEnabled) rects.sos = sosButtonFrame(safeTop, width)
	return rects
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
	return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

// Pairs of named frames that overlap — the empty list is the goal.
export function overlappingPairs(rects: Record<string, Rect>): [string, string][] {
	const names = Object.keys(rects)
	const pairs: [string, string][] = []
	for (let i = 0; i < names.length; i++) {
		for (let j = i + 1; j < names.length; j++) {
			if (rectsOverlap(rects[names[i]], rects[names[j]])) pairs.push([names[i], names[j]])
		}
	}
	return pairs
}
