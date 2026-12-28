import { useCallback, useContext } from 'react'
import type { MarkerEvent } from 'react-map-gl/maplibre'

import type { AssetMarkerViewProps } from './asset-marker-view'
import { MeasurePickContext } from './map-measure/measure-pick-context'

type PointerProps = Pick<
	AssetMarkerViewProps,
	'asset' | 'selected' | 'onToggleSelect' | 'onOpenAssetMenu' | 'onOpenGroupMenu' | 'onClosePoiMenu'
>

// A Moyen marker's click (selects it, or snaps « Mesurer » to it) and right click, in 2D
// and 3D: on a selected Moyen, the grouped menu. Whatever `canManage`, as for a POI.
export function useAssetMarkerPointer(assetId: string, props: PointerProps) {
	const { asset, selected, onToggleSelect, onOpenAssetMenu, onOpenGroupMenu, onClosePoiMenu } =
		props
	const pick = useContext(MeasurePickContext)
	const handleClick = useCallback(
		(event: MarkerEvent<MouseEvent>) => {
			event.originalEvent.stopPropagation()
			pick ? pick({ kind: 'asset', id: assetId }) : onToggleSelect(assetId)
		},
		[onToggleSelect, assetId, pick],
	)
	const handleContextMenu = useCallback(
		(event: React.MouseEvent) => {
			if (!asset) return
			event.preventDefault()
			event.stopPropagation()
			onClosePoiMenu()
			if (selected) onOpenGroupMenu({ x: event.clientX, y: event.clientY })
			else onOpenAssetMenu({ asset, x: event.clientX, y: event.clientY })
		},
		[asset, selected, onClosePoiMenu, onOpenGroupMenu, onOpenAssetMenu],
	)
	return { handleClick, handleContextMenu }
}
