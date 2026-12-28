import { type RefObject, useEffect } from 'react'
import type { TerraDraw } from 'terra-draw'

// Drawing a Zone with a finger. Each touch on the map is a vertex; no double
// tap closes the shape: « Terminer » does, once there are three vertices. It goes through the
// same 'finish' as a desktop draw, so the creation dialog opens as it always has.

/** The polygon terra-draw is drawing: its vertices, the provisional one aside. */
export function drawnVertexCount(draw: Pick<TerraDraw, 'getSnapshot'>): number {
	const drawing = draw
		.getSnapshot()
		.find((feature) => feature.properties.mode === 'polygon' && feature.properties.currentlyDrawing)
	const count = drawing?.properties.committedCoordinateCount
	return typeof count === 'number' ? count : 0
}

export const MIN_ZONE_VERTICES = 3

/** Closes the polygon being drawn: terra-draw finishes it on « Entrée » sent to the map. */
export function finishPolygonDraw(mapEventElement: EventTarget | undefined) {
	mapEventElement?.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }))
}

/** Drops it, on « Échap »: stopping terra-draw alone keeps the shape for the next draw. */
export function cancelPolygonDraw(mapEventElement: EventTarget | undefined) {
	mapEventElement?.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }))
}

// The vertices of a Zone being drawn or reshaped, large enough for a finger. terra-draw's grab
// radius (40 px, `pointerDistance`) already is.
const FINGER = { select: { selectionPointWidth: 11 }, polygon: { closingPointWidth: 11 } }
const DEFAULT = {
	select: { selectionPointWidth: undefined },
	polygon: { closingPointWidth: undefined },
}

function setVertexStyles(draw: TerraDraw, styles: typeof FINGER | typeof DEFAULT) {
	try {
		draw.updateModeOptions('select', { styles: styles.select })
		draw.updateModeOptions('polygon', { styles: styles.polygon })
	} catch {
		// Only while terra-draw runs: a session that just ended keeps nothing to restyle.
	}
}

export function useFingerSizedVertices(terraDrawRef: RefObject<TerraDraw | null>, active: boolean) {
	useEffect(() => {
		const draw = terraDrawRef.current
		if (!active || !draw) return
		// The map starts terra-draw in its own effect, which runs after this one.
		const frame = requestAnimationFrame(() => setVertexStyles(draw, FINGER))
		return () => {
			cancelAnimationFrame(frame)
			setVertexStyles(draw, DEFAULT)
		}
	}, [terraDrawRef, active])
}
