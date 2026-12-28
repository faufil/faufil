import type { OperationPerimeter } from '@faufil/domain'

import type { MapDisplaySheetProps } from '../components/MapDisplaySheet'
import { basemapAvailability } from '../lib/basemap-availability'
import { packableStyleUrl } from '../lib/ign-plan-offline'
import type { MapStyleId } from '../lib/map-styles'
import { packStyleId } from '../lib/offline-map-card'
import { packBounds } from '../lib/offline-pack-change'
import { mapLabelInk } from '../theme/map-colors'
import { offlineZoneInk } from '../theme/offline-zone-ink'
import { type BasemapLoadFallbackArgs, useBasemapLoadFallback } from './useBasemapLoadFallback'
import { useMapPreferences } from './useMapPreferences'
import { useOfflineMapPack } from './useOfflineMapPack'
import { useOfflineZone } from './useOfflineZone'

interface Args extends BasemapLoadFallbackArgs {
	operationId: string
	operationName: string
	perimeter: OperationPerimeter | null
}

// What the map draws and the « Affichage de la carte » sheet: display preferences,
// the offline map, the basemap left offline. And online.
export function useMapDisplay({ operationId, operationName, perimeter, ...rest }: Args) {
	const preferences = useMapPreferences()
	const { mapStyleId, mapStyles, apiUrl, hasInstanceStyle, basemapReady } = preferences
	const packUrl = (styleId: MapStyleId) => packableStyleUrl(mapStyles, styleId, apiUrl)
	const offlinePack = useOfflineMapPack(operationId)
	const { pack } = offlinePack
	// A complete pack keeps its tiles when its Périmètre has moved since (the map draws its limit).
	const completePack = pack?.status?.state === 'complete' ? pack.metadata : null
	const completePackStyleId = completePack && packStyleId(completePack)
	const offline = useOfflineZone({
		...{ offlinePack, operationId, operationName, perimeter, mapStyleId, packUrl },
		toggleMapSettings: preferences.onToggleMapSettings,
	})
	const fallback = useBasemapLoadFallback(mapStyleId, hasInstanceStyle, rest)
	const availability = basemapAvailability(fallback.styleId, rest.offline, completePackStyleId)
	const edge = rest.offline && completePack ? packBounds(completePack) : null
	// Offline, the pack's basemap comes from its packed style (« Plan IGN »'s stops at z14).
	function basemapProps({ shownStyleId } = availability) {
		const fromPack = rest.offline && shownStyleId === completePackStyleId
		const mapStyle = (fromPack && packUrl(shownStyleId)) || mapStyles[shownStyleId]
		return { ready: basemapReady, mapStyle, onDidFailLoadingMap: fallback.onMapLoadFailed }
	}

	const sheet: MapDisplaySheetProps = {
		visible: preferences.mapSettingsOpen,
		onClose: preferences.onToggleMapSettings,
		availability: { ...availability, hasInstanceStyle },
		onSelectStyle: preferences.onSelectMapStyle,
		showMoyenLabels: preferences.showMoyenLabels,
		onToggleMoyenLabels: preferences.onToggleMoyenLabels,
		showPoiLabels: preferences.showPoiLabels,
		onTogglePoiLabels: preferences.onTogglePoiLabels,
		offlineMap: offline.card,
	}

	return {
		routeNoticeDismissed: preferences.routeNoticeDismissed,
		onDismissRouteNotice: preferences.onDismissRouteNotice,
		showMoyenLabels: preferences.showMoyenLabels,
		showPoiLabels: preferences.showPoiLabels,
		basemapProps: basemapProps(),
		// Names on the map read against the basemap actually drawn.
		labelInk: mapLabelInk(availability.shownStyleId),
		onOpenSheet: preferences.onToggleMapSettings,
		sheet,
		// « Voir la zone », the Pack's limit offline, the ink both read in here.
		zone: { zoneSheet: offline.zoneSheet, ink: offlineZoneInk(availability.shownStyleId), edge },
	}
}
