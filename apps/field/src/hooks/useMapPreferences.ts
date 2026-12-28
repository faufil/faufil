import { useEffect, useMemo, useState } from 'react'

import { defaultMapStyleId, hasInstanceStyle } from '../lib/default-map-style'
import {
	loadStoredShowMoyenLabels,
	loadStoredShowPoiLabels,
	persistShowMoyenLabels,
	persistShowPoiLabels,
} from '../lib/map-preferences'
import { buildMapStyles } from '../lib/map-styles'
import { dismissRouteNotice, loadRouteNoticeDismissed } from '../lib/route-notice-dismissal'
import { useServerProfile } from '../lib/server-profile'
import { useTheme } from '../theme'
import { useStoredMapStyleId } from './useStoredMapStyleId'

// MapScreen's per-device display preferences (route notice, basemap, Moyen/POI
// labels, the settings sheet's open flag): each one starts at a sync default, resolves
// the real value async and persists on change. `lib/map-preferences.ts` and
// `lib/route-notice-dismissal.ts` are pure and tested; this hook only wires them.
export function useMapPreferences() {
	// Persisted per-device, not per-session: once dismissed, this stays
	// hidden even after the app restarts or a different route is later drawn.
	// Starts `false` (visible) rather than "unknown": a one-frame flash of this small
	// overlay isn't worth blocking the whole screen's render for.
	const [routeNoticeDismissed, setRouteNoticeDismissed] = useState(false)
	useEffect(() => {
		loadRouteNoticeDismissed().then(setRouteNoticeDismissed)
	}, [])
	function onDismissRouteNotice() {
		setRouteNoticeDismissed(true)
		void dismissRouteNotice()
	}

	// per-device map display preferences, same "start at a sync
	// default, resolve the real value async" precedent as routeNoticeDismissed above.
	const stored = useStoredMapStyleId()
	const [showMoyenLabels, setShowMoyenLabels] = useState(true)
	const [showPoiLabels, setShowPoiLabels] = useState(true)
	const [mapSettingsOpen, setMapSettingsOpen] = useState(false)
	useEffect(() => {
		loadStoredShowMoyenLabels().then(setShowMoyenLabels)
		loadStoredShowPoiLabels().then(setShowPoiLabels)
	}, [])
	// "Plan" no longer hardcodes its URL; it follows the active
	// ServerProfile (see server-profile.ts's own `mapStyleUrl` comment). Memoized so
	// switching basemap alone (mapStyleId, unaffected by the profile) doesn't rebuild
	// the Satellite/Topo StyleSpecification objects on every render — same "stable ref"
	// discipline MapScreen's own marker/route/zone collections follow.
	const { profile } = useServerProfile()
	// « Plan IGN » is served by the profile's own API.
	const { apiUrl, mapStyleUrl } = profile
	const mapStyles = useMemo(
		() => buildMapStyles({ streetsStyleUrl: mapStyleUrl, apiUrl }),
		[mapStyleUrl, apiUrl],
	)
	// The default follows the theme; a basemap chosen by hand does not.
	const { scheme } = useTheme()
	const mapStyleId = stored.storedStyleId ?? defaultMapStyleId(mapStyleUrl, scheme)
	function onToggleMoyenLabels() {
		const next = !showMoyenLabels
		setShowMoyenLabels(next)
		void persistShowMoyenLabels(next)
	}
	function onTogglePoiLabels() {
		const next = !showPoiLabels
		setShowPoiLabels(next)
		void persistShowPoiLabels(next)
	}
	// The « Affichage de la carte » sheet.
	function onToggleMapSettings() {
		setMapSettingsOpen((open) => !open)
	}

	return {
		routeNoticeDismissed,
		onDismissRouteNotice,
		mapStyleId,
		basemapReady: stored.ready,
		mapStyles,
		apiUrl,
		hasInstanceStyle: hasInstanceStyle(mapStyleUrl),
		onSelectMapStyle: stored.select,
		showMoyenLabels,
		onToggleMoyenLabels,
		showPoiLabels,
		onTogglePoiLabels,
		mapSettingsOpen,
		onToggleMapSettings,
	}
}
