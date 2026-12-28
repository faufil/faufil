import { useCallback, useState } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

// A drag doesn't persist immediately — it just parks the drop as "pending" (which
// overrides the dragged marker's rendered position, see AssetMarkerView/
// PoiMarkerView's `pendingPosition` prop) until confirmed. Screen coordinates for
// the confirm popup come from projecting the drop's lngLat back through the map
// instance, consistent with the container-relative `position: absolute` popup
// that renders it (see ConfirmCancelPopup's callers in operation-map.tsx).
export type PendingDrag = {
	id: string
	lat: number
	lon: number
	x: number
	y: number
}

// Shared by the two draggable marker kinds (Moyen, POI) — see operation-map.tsx's
// `assetDrag`/`poiDrag`. Each caller supplies its own `mapRef` (read at drag-end
// time to project lngLat → screen px) and its own `onConfirm` (the mutation the
// drag actually persists — setManualPosition for a Moyen, poi.update for a POI).
export function usePendingDrag(
	mapRef: React.RefObject<MapRef | null>,
	onConfirm: (id: string, lat: number, lon: number) => void,
) {
	const [pending, setPending] = useState<PendingDrag | null>(null)

	const handleDragEnd = useCallback(
		(id: string, lat: number, lon: number) => {
			const point = mapRef.current?.project([lon, lat])
			setPending({ id, lat, lon, x: point?.x ?? 0, y: point?.y ?? 0 })
		},
		[mapRef],
	)

	const confirm = useCallback(() => {
		setPending((current) => {
			if (current) onConfirm(current.id, current.lat, current.lon)
			return null
		})
	}, [onConfirm])

	const cancel = useCallback(() => setPending(null), [])

	return { pending, handleDragEnd, confirm, cancel }
}
