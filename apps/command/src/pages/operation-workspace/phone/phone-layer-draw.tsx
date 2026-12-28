import { type RefObject, useEffect, useRef, useState } from 'react'
import type { TerraDraw } from 'terra-draw'

import { LAYER_DRAW_MODE_BY_TOOL } from '../layer-draw-modes'
import type { LayerDrawTool, useLayerWorkspace } from '../use-layer-workspace'
import { useOperationWorkspace } from '../workspace-context'
import { PhoneDrawBar } from './phone-draw-bar'
import type { MapDrawRefs } from './phone-map-drawing'
import { cancelPolygonDraw, finishPolygonDraw } from './phone-zone-draw'

// Drawing an Objet de calque with a finger, with the same gestures and the
// same « Annuler / Terminer » bar as a Zone: a touch places the point, or each touch adds
// a vertex and « Terminer » ends the line or the polygon. The floating toolbar of the desktop
// steps aside: the tools are in « Ajouter » and in a Calque's « ⋯ ».
const MIN_VERTICES: Record<LayerDrawTool, number> = { Point: 1, LineString: 2, Polygon: 3 }

const HINT: Record<LayerDrawTool, string> = {
	Point: 'workspace.phone.layers.pointHint',
	LineString: 'workspace.phone.poi.drawHint',
	Polygon: 'workspace.phone.poi.drawHint',
}

/**
 * Vertices placed on the shape terra-draw is drawing in `mode`, the provisional one aside. The
 * polygon mode counts them; the line mode does not, and its line ends on the moving point.
 */
export function committedVertexCount(draw: Pick<TerraDraw, 'getSnapshot'>, mode: string): number {
	const sketch = draw.getSnapshot().find((feature) => feature.properties.mode === mode)
	if (!sketch) return 0
	const count = sketch.properties.committedCoordinateCount
	if (typeof count === 'number') return count
	return sketch.geometry.type === 'LineString'
		? Math.max(0, sketch.geometry.coordinates.length - 1)
		: 0
}

function useCommittedVertices(
	terraDrawRef: RefObject<TerraDraw | null>,
	tool: LayerDrawTool | null,
) {
	const [count, setCount] = useState(0)
	useEffect(() => {
		const draw = terraDrawRef.current
		setCount(0)
		if (!tool || !draw) return
		const mode = LAYER_DRAW_MODE_BY_TOOL[tool]
		const update = () => setCount(committedVertexCount(draw, mode))
		draw.on('change', update)
		return () => draw.off('change', update)
	}, [terraDrawRef, tool])
	return count
}

// A drawing ended, saved or not: the panel comes back to half height, on the new Objet's sheet
// or on the tree.
function useRaiseWhenDone(
	drawTool: LayerDrawTool | null,
	setSheetHeight: (height: 'medium') => void,
) {
	const was = useRef(drawTool)
	useEffect(() => {
		if (was.current && !drawTool) setSheetHeight('medium')
		was.current = drawTool
	}, [drawTool, setSheetHeight])
}

export function PhoneLayerDrawBar({
	draw,
	layerWorkspace,
	shown,
	onSaveShape,
	onCancelShape,
}: {
	draw: MapDrawRefs
	layerWorkspace: ReturnType<typeof useLayerWorkspace>
	// Editing, on the Calques tab, with no Zone or image session holding the map.
	shown: boolean
	onSaveShape: () => void
	onCancelShape: () => void
}) {
	const { phoneSheet } = useOperationWorkspace()
	const { drawTool, setDrawTool, editingShapeId } = layerWorkspace
	const tool = shown ? drawTool : null
	const vertices = useCommittedVertices(draw.terraDrawRef, tool)
	useRaiseWhenDone(drawTool, phoneSheet.setSheetHeight)
	const bottomInset = phoneSheet.mapInset
	const canvas = () => draw.mapRef.current?.getMap().getCanvas() // where terra-draw listens

	if (editingShapeId) {
		return (
			<PhoneDrawBar
				bottomInset={bottomInset}
				hint="workspace.phone.poi.reshapeHint"
				canFinish
				onCancel={onCancelShape}
				onFinish={onSaveShape}
			/>
		)
	}
	if (!tool) return null
	return (
		<PhoneDrawBar
			bottomInset={bottomInset}
			hint={HINT[tool]}
			canFinish={vertices >= MIN_VERTICES[tool]}
			onCancel={() => {
				cancelPolygonDraw(canvas())
				setDrawTool(null)
			}}
			// A point is done as soon as it is placed.
			onFinish={tool === 'Point' ? undefined : () => finishPolygonDraw(canvas())}
		/>
	)
}
