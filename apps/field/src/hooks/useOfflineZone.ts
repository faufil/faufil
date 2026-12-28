import type { OperationPerimeter } from '@faufil/domain'
import { useState } from 'react'

import type { MapDisplaySheetProps } from '../components/MapDisplaySheet'
import type { OfflineZoneSheetProps } from '../components/OfflineZoneSheet'
import { exceedsPackLimit } from '../lib/ign-plan-offline'
import type { MapStyleId } from '../lib/map-styles'
import { offlineMapCardState, packStyleId } from '../lib/offline-map-card'
import { useHeldZoneView } from './useHeldZoneView'
import type { useOfflineMapPack } from './useOfflineMapPack'

interface Args {
	offlinePack: ReturnType<typeof useOfflineMapPack>
	operationId: string
	operationName: string
	perimeter: OperationPerimeter | null
	mapStyleId: MapStyleId
	packUrl: (styleId: MapStyleId) => string | null
	toggleMapSettings: () => void
}

export type OfflineZoneSheetState = Omit<OfflineZoneSheetProps, 'position' | 'onHeight'>

// The « Carte hors ligne » line of « Affichage de la carte », and « Voir la
// zone », which trades that sheet for the zone and its own sheet, where the actions are.
export function useOfflineZone({
	offlinePack,
	operationId,
	operationName,
	perimeter,
	mapStyleId,
	packUrl,
	toggleMapSettings,
}: Args) {
	const { pack } = offlinePack
	const [zoneOpen, setZoneOpen] = useState(false)
	const cardState = offlineMapCardState({
		loaded: offlinePack.loaded,
		pack,
		error: offlinePack.error,
		perimeter,
		selectedStyleId: mapStyleId,
		selectedPackable: packUrl(mapStyleId) !== null,
	})
	const { state, zone } = useHeldZoneView({ zoneOpen, cardState, pack, perimeter })
	// The sheet unmounts without `onClose` when the zone goes (Pack deleted, Périmètre
	// removed): closing it here keeps it from coming back on its own with the next zone.
	if (zoneOpen && zone === null) setZoneOpen(false)

	function showZone() {
		toggleMapSettings()
		setZoneOpen(true)
	}
	function backToDisplay() {
		setZoneOpen(false)
		toggleMapSettings()
	}
	function downloadStyle(styleId: MapStyleId) {
		const styleUrl = packUrl(styleId)
		// The sheet offers no button then; this also covers « Réessayer ».
		if (!perimeter || styleUrl === null || exceedsPackLimit(styleId, perimeter)) return
		void offlinePack.download({
			operationId,
			operationName,
			perimeter,
			mapStyleId: styleId,
			packableStyleUrl: styleUrl,
		})
	}

	const card: MapDisplaySheetProps['offlineMap'] = { state, zone, onShowZone: showZone }
	// Closing the sheet during a download does not stop it: the pack outlives the sheet.
	const zoneSheet: OfflineZoneSheetState | null = zone && {
		visible: zoneOpen,
		state,
		zone,
		busy: offlinePack.busy,
		onBack: backToDisplay,
		onClose: () => setZoneOpen(false),
		onDownload: () => downloadStyle(mapStyleId),
		// Same basemap, new Périmètre.
		onUpdate: () => pack && downloadStyle(packStyleId(pack.metadata)),
		onRetry: () => (pack ? offlinePack.resume() : downloadStyle(mapStyleId)),
		onDelete: offlinePack.remove,
		onChooseBasemap: backToDisplay,
	}
	return { card, zoneSheet }
}
