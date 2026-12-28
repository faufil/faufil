import type { OperationPerimeter } from '@faufil/domain'
import {
	TerraDraw,
	type TerraDrawExtend,
	TerraDrawRectangleMode,
	TerraDrawSelectMode,
} from 'terra-draw'

import { roundPerimeter, samePerimeter } from '@/lib/perimeter-draft'
import { ringToPerimeter } from '@/lib/perimeter-geometry'

import { loadPerimeterIntoDraw } from './perimeter-draw-feature'

type FeatureId = ReturnType<TerraDraw['getFeatureId']>

// The Périmètre rectangle in terra-draw's select mode: the whole frame drags, and a
// corner resizes it against the opposite one, so it stays a rectangle. Shared by the map
// tab's draw mode (use-zone-drawing.ts) and the Paramètres map.
export const PERIMETER_RECTANGLE_SELECT_FLAGS = {
	feature: {
		draggable: true,
		coordinates: {
			draggable: false,
			resizable: 'opposite',
			midpoints: false,
			deletable: false,
		},
	},
} as const

export function readPerimeterFeature(draw: TerraDraw, id: FeatureId): OperationPerimeter | null {
	const feature = draw.getSnapshotFeature(id)
	if (feature?.geometry.type !== 'Polygon') return null
	return ringToPerimeter(feature.geometry.coordinates[0] as [number, number][])
}

// The brand green (design-tokens primary 500), as hex: terra-draw takes no oklch.
export const FRAME_COLOR = '#397400'

// The interactions that leave the frame somewhere new: drawn, moved, resized.
const PERIMETER_EDIT_ACTIONS = new Set(['draw', 'dragFeature', 'dragCoordinateResize'])

export interface PerimeterDrawSession {
	// Puts this frame on the map, or an empty rectangle draw for null. A frame the session
	// itself just reported is already there and is left alone.
	show: (perimeter: OperationPerimeter | null) => void
	stop: () => void
}

// The Paramètres map's own terra-draw: one rectangle, drawn when there is none,
// otherwise moved and resized. Every change goes to `onChange`, rounded like the fields;
// nothing is saved here.
export function startPerimeterDrawSession(
	adapter: TerraDrawExtend.TerraDrawBaseAdapter,
	onChange: (perimeter: OperationPerimeter) => void,
): PerimeterDrawSession {
	const draw = new TerraDraw({
		adapter,
		modes: [
			new TerraDrawRectangleMode({
				styles: {
					fillColor: FRAME_COLOR,
					fillOpacity: 0.12,
					outlineColor: FRAME_COLOR,
					outlineWidth: 2,
				},
			}),
			new TerraDrawSelectMode({
				flags: { rectangle: PERIMETER_RECTANGLE_SELECT_FLAGS },
				styles: {
					selectedPolygonColor: FRAME_COLOR,
					selectedPolygonFillOpacity: 0.12,
					selectedPolygonOutlineColor: FRAME_COLOR,
					selectedPolygonOutlineWidth: 2,
					selectionPointColor: '#ffffff',
					selectionPointOutlineColor: FRAME_COLOR,
					selectionPointOutlineWidth: 2,
					selectionPointWidth: 5,
				},
			}),
		],
	})
	draw.start()
	let featureId: FeatureId | null = null
	let shown: OperationPerimeter | null = null
	let started = false

	draw.on('finish', (id, context) => {
		if (!PERIMETER_EDIT_ACTIONS.has(context.action)) return
		if (context.action === 'draw') {
			featureId = id
			draw.setMode('select')
			draw.selectFeature(id)
		}
		const perimeter = readPerimeterFeature(draw, id)
		if (!perimeter) return
		shown = roundPerimeter(perimeter)
		onChange(shown)
	})

	return {
		show(perimeter) {
			if (started && samePerimeter(perimeter, shown)) return
			started = true
			if (featureId !== null && draw.hasFeature(featureId)) draw.removeFeatures([featureId])
			shown = perimeter
			featureId = perimeter ? loadPerimeterIntoDraw(draw, perimeter) : null
			if (!perimeter) draw.setMode('rectangle')
		},
		stop() {
			draw.stop()
		},
	}
}
