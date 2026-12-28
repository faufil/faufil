import {
	TerraDrawLineStringMode,
	TerraDrawPointMode,
	TerraDrawPolygonMode,
	type TerraDrawSelectMode,
} from 'terra-draw'

import type { LayerDrawTool } from './use-layer-workspace'

// The terra-draw modes of the Objets de calque. They live in the same
// TerraDraw instance as the Zones and the Périmètre (use-zone-drawing.ts) under
// their own mode names, so the select mode can give an Objet the full vertex
// editing (add on the midpoints, delete, move whole) that a Zone does not get.
export const LAYER_DRAW_MODE_BY_TOOL: Record<LayerDrawTool, string> = {
	Point: 'layer-point',
	LineString: 'layer-line',
	Polygon: 'layer-polygon',
}

const LAYER_MODE_NAMES: ReadonlySet<string> = new Set(Object.values(LAYER_DRAW_MODE_BY_TOOL))

export function isLayerDrawMode(mode: string | undefined): boolean {
	return mode !== undefined && LAYER_MODE_NAMES.has(mode)
}

// Violet, first swatch of the Calque palette: never the blue of the routes nor
// the red of the danger.
const DRAW_COLOR = '#6d4bb0'

// A function: a mode instance belongs to one TerraDraw, and the map (so its
// TerraDraw) can be mounted again.
export const createLayerDrawModes = () => [
	new TerraDrawPointMode({
		modeName: LAYER_DRAW_MODE_BY_TOOL.Point,
		styles: { pointColor: DRAW_COLOR, pointWidth: 7, pointOutlineColor: '#ffffff' },
	}),
	new TerraDrawLineStringMode({
		modeName: LAYER_DRAW_MODE_BY_TOOL.LineString,
		styles: { lineStringColor: DRAW_COLOR, lineStringWidth: 3 },
	}),
	new TerraDrawPolygonMode({
		modeName: LAYER_DRAW_MODE_BY_TOOL.Polygon,
		styles: {
			fillColor: DRAW_COLOR,
			fillOpacity: 0.25,
			outlineColor: DRAW_COLOR,
			outlineWidth: 3,
		},
	}),
]

type SelectFlags = NonNullable<ConstructorParameters<typeof TerraDrawSelectMode>[0]>['flags']

const EDITABLE_SHAPE = {
	feature: {
		draggable: true,
		coordinates: { draggable: true, midpoints: true, deletable: true },
	},
}

export const LAYER_SELECT_FLAGS: NonNullable<SelectFlags> = {
	[LAYER_DRAW_MODE_BY_TOOL.Point]: { feature: { draggable: true } },
	[LAYER_DRAW_MODE_BY_TOOL.LineString]: EDITABLE_SHAPE,
	[LAYER_DRAW_MODE_BY_TOOL.Polygon]: EDITABLE_SHAPE,
}
