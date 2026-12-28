import type { RefObject } from 'react'
import type { TerraDrawModeUndoRedo } from 'terra-draw'

import { LayerDrawOverlay } from './layer-draw-overlay'
import { PhoneLayerDrawBar } from './phone/phone-layer-draw'
import type { MapDrawRefs } from './phone/phone-map-drawing'
import { usePhoneMap } from './phone/use-phone-map'
import { useLayerDrawing } from './use-layer-drawing'
import { useOptionalOperationWorkspace } from './workspace-context'

interface MapLayerDrawingProps {
	draw: MapDrawRefs // The phone's draw bar finishes the shape on the map
	modeUndoRef: RefObject<TerraDrawModeUndoRedo>
	mapLoaded: boolean
	hoistTerraDrawLayers: () => void
	operationId: string
	zoneSessionOpen: boolean
}

// Mounted next to the map: wires the layer drawing session to the TerraDraw instance of
// the Zones and shows its toolbar, hint and confirm bars, or on a phone its bar.
// Renders nothing outside the Operation workspace (public link).
export function MapLayerDrawing({ draw, zoneSessionOpen, ...props }: MapLayerDrawingProps) {
	const ws = useOptionalOperationWorkspace()
	const phone = usePhoneMap()
	const layerWorkspace = ws?.layerWorkspace
	const terraDrawRef = draw.terraDrawRef
	const drawing = useLayerDrawing({ ...props, terraDrawRef, layerWorkspace, zoneSessionOpen })
	if (!ws || !layerWorkspace) return null
	const canEdit = ws.canManageOps && !ws.readOnly
	const onSaveShape = drawing.saveShapeEdit
	const onCancelShape = drawing.cancelShapeEdit
	if (phone) {
		const shown = canEdit && layerWorkspace.calquesTabOpen && !zoneSessionOpen
		const free = shown && !layerWorkspace.imagePlacement.draft
		return (
			<PhoneLayerDrawBar {...{ draw, layerWorkspace, onSaveShape, onCancelShape }} shown={free} />
		)
	}
	return (
		<LayerDrawOverlay
			layerWorkspace={layerWorkspace}
			canEdit={canEdit}
			zoneSessionOpen={zoneSessionOpen}
			ready={props.mapLoaded}
			status={drawing.status}
			onUndoVertex={drawing.undoVertex}
			onSaveShape={onSaveShape}
			onCancelShape={onCancelShape}
		/>
	)
}
