import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import type { TerraDraw } from 'terra-draw'

import { ConfirmCancelPopup } from '../confirm-cancel-popup'
import { useOptionalOperationWorkspace } from '../workspace-context'
import { PhoneDrawBar } from './phone-draw-bar'
import { PhonePoiPin } from './phone-poi-pin'
import {
	MIN_ZONE_VERTICES,
	cancelPolygonDraw,
	finishPolygonDraw,
	useFingerSizedVertices,
} from './phone-zone-draw'
import { useDrawnVertexCount } from './use-drawn-vertex-count'
import { usePhoneMap } from './use-phone-map'

export interface MapDrawRefs {
	terraDrawRef: RefObject<TerraDraw | null>
	mapRef: RefObject<MapRef | null>
}

// A Zone's drawing and reshaping controls over the map: the desktop's popup under the shape, or on
// a phone a bar above the panel, with the pin of a point being added.
export function ZoneDrawControls({
	editingZoneId,
	confirmZoneEdit,
	cancelZoneEdit,
	draw,
}: {
	editingZoneId: string | null
	confirmZoneEdit: () => void
	cancelZoneEdit: () => void
	draw: MapDrawRefs
}) {
	const workspace = useOptionalOperationWorkspace()
	const phone = usePhoneMap()
	const drawing = phone && !!workspace?.drawModeActive
	const vertexCount = useDrawnVertexCount(draw.terraDrawRef, drawing)
	useFingerSizedVertices(draw.terraDrawRef, phone && (drawing || !!editingZoneId))
	if (!phone || !workspace) {
		return editingZoneId ? (
			<ConfirmCancelPopup
				className="bottom-4 left-1/2 -translate-x-1/2"
				onConfirm={confirmZoneEdit}
				onCancel={cancelZoneEdit}
			/>
		) : null
	}
	const bottomInset = workspace.phoneSheet.mapInset
	const canvas = () => draw.mapRef.current?.getMap().getCanvas() // where terra-draw listens
	return (
		<>
			{workspace.poiPlacement.placing && <PhonePoiPin bottomInset={bottomInset} />}
			{drawing && (
				<PhoneDrawBar
					bottomInset={bottomInset}
					hint="workspace.phone.poi.drawHint"
					canFinish={vertexCount >= MIN_ZONE_VERTICES}
					onCancel={() => {
						cancelPolygonDraw(canvas())
						workspace.cancelZoneDraw()
					}}
					onFinish={() => finishPolygonDraw(canvas())}
				/>
			)}
			{editingZoneId && (
				<PhoneDrawBar
					bottomInset={bottomInset}
					hint="workspace.phone.poi.reshapeHint"
					canFinish
					onCancel={cancelZoneEdit}
					onFinish={confirmZoneEdit}
				/>
			)}
		</>
	)
}
