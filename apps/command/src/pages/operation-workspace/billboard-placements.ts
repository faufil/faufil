import {
	BILLBOARD_ICON_PX,
	type BillboardAnchor,
	type BillboardPlacement,
	layoutBillboards,
} from '@/lib/asset-billboard-layout'
import type { LabelObstacle, LabelPlacement } from '@/lib/asset-label-layout'
import { measureLabelWidth } from '@/lib/label-width'
import { truncateMarkerLabel } from '@/lib/marker-label'
import { ASSET_LABEL_FONT, POI_LABEL_FONT } from '@/lib/marker-label-fonts'
import { markerRefKey } from '@/lib/marker-ref-key'
import type { MarkerScreenPoint } from '@/lib/marker-screen-points'

import type { PoiRow } from './dialogs'
import type { AssetRow, LivePosition } from './operation-map-types'

// Geometry of PoiMarkerView: its badge, and its name (`text-xs px-1`, 16px high).
const POI_MARKER_PX = 26
const POI_LABEL_HEIGHT_PX = 16
const POI_LABEL_PADDING_X = 8
// The 3D label's name: `px-1.5` and the 1.5px border on each side.
const NAME_PADDING_X = 15

export interface BillboardInputs {
	points: readonly MarkerScreenPoint[]
	labelPlacements: ReadonlyMap<string, LabelPlacement>
	markerById: ReadonlyMap<string, LivePosition>
	assetById: ReadonlyMap<string, AssetRow>
	poiPositionById: ReadonlyMap<string, PoiRow>
	markerName: (name: string | undefined, position: LivePosition) => string | undefined
	showAssetLabels: boolean
	hoveredAssetId: string | null | undefined
	selectedAssetIds: ReadonlySet<string>
	alarmedAssetIds: ReadonlySet<string>
}

function priorityOf(assetId: string, inputs: BillboardInputs): number {
	if (inputs.hoveredAssetId === assetId) return 3
	if (inputs.selectedAssetIds.has(assetId)) return 2
	return inputs.alarmedAssetIds.has(assetId) ? 1 : 0
}

// The Moyens' 3D panels avoid each other, the POI markers and the POI names
// (placed first, by the 2D layout). Keyed by asset id.
export function billboardPlacements(inputs: BillboardInputs): Map<string, BillboardPlacement> {
	const anchors: BillboardAnchor[] = []
	const obstacles: LabelObstacle[] = []
	for (const { ref, x, y } of inputs.points) {
		if (ref.kind === 'poi') {
			obstacles.push({ x, y, width: POI_MARKER_PX, height: POI_MARKER_PX })
			const poi = inputs.poiPositionById.get(ref.id)
			const label = inputs.labelPlacements.get(markerRefKey('poi', ref.id))
			if (!poi || !label) continue
			const width = measureLabelWidth(poi.name, POI_LABEL_FONT, POI_LABEL_PADDING_X)
			obstacles.push({ x: x + label.dx, y: y + label.dy, width, height: POI_LABEL_HEIGHT_PX })
			continue
		}
		const position = inputs.markerById.get(ref.id)
		if (!position) continue
		const name = inputs.markerName(inputs.assetById.get(ref.id)?.name, position) ?? ''
		const focused = inputs.hoveredAssetId === ref.id || inputs.selectedAssetIds.has(ref.id)
		anchors.push({
			id: ref.id,
			x,
			y,
			width:
				BILLBOARD_ICON_PX +
				measureLabelWidth(truncateMarkerLabel(name), ASSET_LABEL_FONT, NAME_PADDING_X),
			priority: priorityOf(ref.id, inputs),
			iconOnly: !inputs.showAssetLabels && !focused,
		})
	}
	return layoutBillboards(anchors, obstacles)
}
