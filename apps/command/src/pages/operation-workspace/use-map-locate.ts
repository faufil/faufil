import { useLocation, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'

export type MapPoint = { lat: number; lon: number }

export type LocateTarget =
	| { kind: 'poi' | 'zone'; id: string }
	| ({ kind: 'point'; marker?: boolean } & MapPoint) // A marker where nothing stands
	| ({ kind: 'pan' } & MapPoint) // Only if off screen, at the same zoom
	| { kind: 'points'; points: MapPoint[] }

export const POINT_ZOOM = 14

// What the panels and banners ask the Operation map to show.
export function useMapLocate(operationId: string, selectAsset: (assetId: string) => void) {
	const navigate = useNavigate()
	const pathname = useLocation({ select: (location) => location.pathname })
	// A fresh object every call: locating twice re-triggers flyTo.
	const [locateTarget, setLocateTarget] = useState<LocateTarget | null>(null)

	function locatePoiOrZone(kind: 'poi' | 'zone', id: string) {
		setLocateTarget({ kind, id })
	}

	// Usable from any tab. Paramètres mounts no map: the point then goes in
	// the URL, which the map reads as its initial camera when it mounts.
	function showOnMap(assetId: string | null, point: MapPoint | null, marker?: boolean) {
		if (assetId) selectAsset(assetId)
		const hasMap = !pathname.includes('/parametres')
		setLocateTarget(hasMap && point ? { kind: 'point', ...point, marker } : null)
		if (hasMap && !pathname.endsWith('/timeTravel')) return
		navigate({
			to: '/operations/$operationId/equipes',
			params: { operationId },
			search: (prev) => (point ? { ...prev, ...point, zoom: POINT_ZOOM } : prev),
		})
	}

	function locatePoints(points: MapPoint[]) {
		if (points.length > 0) setLocateTarget({ kind: 'points', points }) // A Tournée
	}
	const panMapTo = (point: MapPoint) => setLocateTarget({ kind: 'pan', ...point })

	return { locateTarget, locatePoiOrZone, locatePoints, showOnMap, panMapTo }
}
