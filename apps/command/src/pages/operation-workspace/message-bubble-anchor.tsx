import type { ReactNode, RefObject } from 'react'
import { useMemo } from 'react'
import { type MapRef, Popup } from 'react-map-gl/maplibre'

import type { MarkerCluster } from '@/lib/asset-spiderfy'
import { type LonLat, type MarkerLocation, locateMarker, lonLatLookup } from '@/lib/marker-location'
import { markerRefKey } from '@/lib/marker-ref-key'

import { ASSET_MARKER_TEARDROP_HEIGHT } from './asset-marker-view'
import type { BubblePlacement } from './message-map-bubble'

// The bubble of a field message points at its author's Moyen marker
// as drawn (alone, fanned in a ring, or inside a counted point), never at the message's
// own position. Docked bottom-left when that marker is out of view or missing.

// What useMarkerLayout draws, plus each Moyen's badge footprint.
export interface DrawnMarkers {
	markerClusters: readonly MarkerCluster[]
	markerById: ReadonlyMap<string, LonLat>
	poiPositionById: ReadonlyMap<string, LonLat>
	assetPadById: ReadonlyMap<string, number>
}

export function resolveBubblePlacement(
	location: MarkerLocation | null,
	inView: (lon: number, lat: number) => boolean,
): BubblePlacement {
	if (!location) return 'noPosition'
	return inView(location.lon, location.lat) ? 'anchored' : 'outOfView'
}

// How far above its point the bubble's tip sits: past the marker it points at, so the
// marker stays clickable. A Moyen turns its teardrop with its heading, so its reach is
// half the teardrop's height whatever the direction, times 1.25 while « Voir sur la
// carte » pulses it (`scale-125`); its badges add `padPx`. A counted point (`size-8`,
// marker-cluster-point-view.tsx) reaches 16 px.
const ASSET_MARKER_REACH_PX = Math.ceil((ASSET_MARKER_TEARDROP_HEIGHT / 2) * 1.25)
const GROUP_POINT_REACH_PX = 16
const BUBBLE_TIP_GAP_PX = 3

export function bubblePopupOffset(location: MarkerLocation, padPx = 0): [number, number] {
	const reach = location.grouped ? GROUP_POINT_REACH_PX : ASSET_MARKER_REACH_PX + padPx
	return [location.offset[0], location.offset[1] - reach - BUBBLE_TIP_GAP_PX]
}

// Where the open bubble goes. `null` while no bubble is open.
export function useBubbleAnchor({
	open,
	authorAssetId,
	markers,
	mapRef,
	viewportVersion,
}: {
	open: boolean
	authorAssetId: string | null
	markers: DrawnMarkers
	mapRef: RefObject<MapRef | null>
	viewportVersion: number
}) {
	const { markerClusters, markerById, poiPositionById, assetPadById } = markers
	const anchor = useMemo(() => {
		if (!authorAssetId) return null
		const lookup = lonLatLookup(markerById, poiPositionById)
		const location = locateMarker(markerClusters, markerRefKey('asset', authorAssetId), lookup)
		return (
			location && { location, offset: bubblePopupOffset(location, assetPadById.get(authorAssetId)) }
		)
	}, [authorAssetId, markerClusters, markerById, poiPositionById, assetPadById])
	// biome-ignore lint/correctness/useExhaustiveDependencies: viewportVersion is the camera's change signal
	const placement = useMemo(() => {
		if (!open) return null
		const bounds = mapRef.current?.getBounds()
		return resolveBubblePlacement(anchor?.location ?? null, (lon, lat) =>
			bounds ? bounds.contains([lon, lat]) : false,
		)
	}, [open, anchor, mapRef, viewportVersion])
	return { placement, anchor }
}

// One Popup whatever the message: it moves with the Moyen instead of remounting, so the
// bar goes on where it was. A click on the map closes it (`onClose`).
export function MessageBubblePopup({
	anchor,
	onClose,
	children,
}: {
	anchor: { location: MarkerLocation; offset: [number, number] }
	onClose: () => void
	children: ReactNode
}) {
	return (
		<Popup
			longitude={anchor.location.lon}
			latitude={anchor.location.lat}
			anchor="bottom"
			offset={anchor.offset}
			closeButton={false}
			// Default focus on open would steal the input's and hold the bubble.
			focusAfterOpen={false}
			maxWidth="none"
			className="message-map-bubble-popup"
			onClose={onClose}
		>
			{children}
		</Popup>
	)
}
