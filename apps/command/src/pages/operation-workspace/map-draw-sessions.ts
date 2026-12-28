import type { useLayerWorkspace } from './use-layer-workspace'

// Which drawing tools hold the map: terra-draw owns the canvas while one is open.
export function mapDrawSessions({
	layerWorkspace,
	drawModeActive,
	editingZoneId,
	drawPerimeterActive,
}: {
	layerWorkspace: ReturnType<typeof useLayerWorkspace> | undefined
	drawModeActive: boolean
	editingZoneId: string | null
	drawPerimeterActive: boolean
}) {
	// An Objet de calque drawn or reshaped: terra-draw owns the canvas, like for a Zone.
	const layerSessionOpen = !!(layerWorkspace?.drawTool || layerWorkspace?.editingShapeId)
	const zoneSessionOpen = drawModeActive || !!editingZoneId || drawPerimeterActive
	const drawSessionOpen = zoneSessionOpen || layerSessionOpen
	return {
		zoneSessionOpen,
		drawSessionOpen,
		// That, or a Calque's settings open: the markers fade (map-entity-layers.tsx).
		calqueFocus: layerSessionOpen || !!layerWorkspace?.stylePreview,
		// Any tool that records a place lays the 3D map flat while it is open.
		flat: drawSessionOpen || !!layerWorkspace?.imagePlacement.draft,
	}
}
