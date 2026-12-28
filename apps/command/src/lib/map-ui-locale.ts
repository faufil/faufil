import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

// MapLibre names the map "Map" and each marker "Map marker" for screen readers, in
// English whatever the app's language. Its `locale` option takes our texts instead. The keys
// on the left are MapLibre's own ids (`src/ui/default_locale.ts`); scale units stay as they are.
const MAPLIBRE_UI_KEYS = {
	'Map.Title': 'mapControls.map',
	'Marker.Title': 'mapControls.marker',
	'NavigationControl.ZoomIn': 'mapControls.zoomIn',
	'NavigationControl.ZoomOut': 'mapControls.zoomOut',
	'NavigationControl.ResetBearing': 'mapControls.resetBearing',
	'Popup.Close': 'mapControls.closePopup',
	'AttributionControl.ToggleAttribution': 'mapControls.toggleAttribution',
	'AttributionControl.MapFeedback': 'mapControls.mapFeedback',
	'FullscreenControl.Enter': 'mapControls.enterFullscreen',
	'FullscreenControl.Exit': 'mapControls.exitFullscreen',
	'GeolocateControl.FindMyLocation': 'mapControls.findMyLocation',
	'GeolocateControl.LocationNotAvailable': 'mapControls.locationNotAvailable',
	'LogoControl.Title': 'mapControls.logo',
	'GlobeControl.Enable': 'mapControls.enableGlobe',
	'GlobeControl.Disable': 'mapControls.disableGlobe',
	'TerrainControl.Enable': 'mapControls.enableTerrain',
	'TerrainControl.Disable': 'mapControls.disableTerrain',
	'CooperativeGesturesHandler.WindowsHelpText': 'mapControls.zoomWindows',
	'CooperativeGesturesHandler.MacHelpText': 'mapControls.zoomMac',
	'CooperativeGesturesHandler.MobileHelpText': 'mapControls.moveMobile',
} as const

export function mapUiLocale(t: (key: string) => string): Record<string, string> {
	return Object.fromEntries(
		Object.entries(MAPLIBRE_UI_KEYS).map(([maplibreId, key]) => [maplibreId, t(key)]),
	)
}

// MapLibre reads `locale` once, when the map is created: after a change of language, an open
// map keeps its labels until it is opened again.
export function useMapUiLocale(): Record<string, string> {
	const { t, i18n } = useTranslation()
	// biome-ignore lint/correctness/useExhaustiveDependencies: `t` keeps its identity across a language change
	return useMemo(() => mapUiLocale(t), [t, i18n.language])
}
