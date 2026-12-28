// Where the reticle sits while « Ajouter un POI » is open: the centre of the part
// of the map still visible, between the controls at the top and the sheet at the bottom.
// The map's own centre would sit under the sheet. The same point is the one handed to
// `unproject` on the type tap, which is what puts the POI exactly under the reticle.

export interface MapViewport {
	width: number
	height: number
	// Bottom of what covers the top of the map (Operation name, destination card).
	visibleTop: number
	// The open sheet's height, measured from the bottom of the map.
	sheetHeight: number
}

export interface ScreenPoint {
	x: number
	y: number
}

export function reticlePoint({ width, height, visibleTop, sheetHeight }: MapViewport): ScreenPoint {
	const visibleBottom = Math.max(height - sheetHeight, 0)
	// A sheet taller than the uncovered strip leaves nothing to centre on: fall back to
	// the middle of whatever remains rather than above the screen.
	const top = Math.min(visibleTop, visibleBottom)
	return { x: width / 2, y: (top + visibleBottom) / 2 }
}
