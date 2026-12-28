import type { MapRef } from '@maplibre/maplibre-react-native'
import type { RefObject } from 'react'
import { OfflineZoneSheet } from '../components/OfflineZoneSheet'
import type { OfflineZoneSheetState } from '../hooks/useOfflineZone'
import { boundsUnion } from '../lib/offline-zone-geometry'
import { type OfflineEdgeArgs, useOfflineEdge } from './MapScreen.OfflineEdge'
import { MapScreenOfflineZoneLayers } from './MapScreen.OfflineZoneLayers'
import { useFrameAboveSheet } from './MapScreen.frame-above-sheet'

// Room above the frame for its tag (30 px), and around it.
const TAG_ROOM_PX = 46

interface Args extends OfflineEdgeArgs {
	zoneSheet: OfflineZoneSheetState | null
	mapRef: RefObject<MapRef | null>
	position: { lat: number; lon: number } | null
}

// « Voir la zone »: frames the zone between the top row and the sheet, and on close
// gives back the view and the position follow there were before. The map stays movable.
// Without network, the Pack's limit while it is closed.
export function useOfflineZoneMode(args: Args) {
	const { zoneSheet, position, ink } = args
	const open = Boolean(zoneSheet?.visible)
	const edge = useOfflineEdge(args, open)
	const zone = zoneSheet?.zone
	const setSheetHeight = useFrameAboveSheet({
		...args,
		open,
		bounds: zone ? boundsUnion(zone.bounds, ...zone.missing) : null,
		topRoom: TAG_ROOM_PX,
	})

	return {
		open,
		layers: open && zone ? <MapScreenOfflineZoneLayers view={zone} ink={ink} /> : edge.layers,
		outside: edge.overlay,
		sheet: zoneSheet && (
			<OfflineZoneSheet {...zoneSheet} position={position} onHeight={setSheetHeight} />
		),
	}
}
