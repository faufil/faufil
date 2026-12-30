import { BasemapSection } from '../map-display/basemap-section'
import { OnMapSection, TrailSection } from '../map-display/map-display-sections'
import type { MapSettingsControlProps } from '../map-display/map-settings-props'
import { ReliefSection } from '../map-display/relief-section'
import { TouchTargets } from '../map-display/touch-targets'
import { persistPhoneShowPoiLabels } from './use-layout-map-display-preferences'

// « Affichage de la carte » on a phone: the desktop's sections, with targets for a finger, and
// the relief while the map is in 3D.
export function PhoneMapDisplay({ settings }: { settings: MapSettingsControlProps }) {
	return (
		<TouchTargets value={true}>
			<BasemapSection {...settings} />
			<ReliefSection terrain={settings.terrain} />
			<OnMapSection {...settings} persistPoiLabels={persistPhoneShowPoiLabels} />
			<TrailSection {...settings} />
		</TouchTargets>
	)
}
