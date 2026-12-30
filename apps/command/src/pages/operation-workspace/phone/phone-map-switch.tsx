import type { RefObject } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import { DesktopMapButtons } from '../map-display/desktop-map-buttons'
import type { MapSettingsControlProps } from '../map-display/map-settings-props'
import { DesktopMapControls } from '../map-view-3d-control'
import { PhoneCompass } from './phone-compass'
import { type MeasureButton, PhoneMapControls } from './phone-map-controls'

// Where the map's controls part (`phone`: use-phone-map.ts): desktop from 768 px up, phone below.

/** Inside the map: zoom, compass and 3D, or the compass alone once turned. */
export function MapCompass(props: { phone: boolean; terrain: MapSettingsControlProps['terrain'] }) {
	return props.phone ? <PhoneCompass /> : <DesktopMapControls terrain={props.terrain} />
}

/** Over the map: Affichage de la carte and Calques at the top left, or the phone's three round buttons. */
export function MapControls({
	phone,
	mapRef,
	bottomInset = 0,
	operationId,
	settings,
	measure,
}: {
	phone: boolean
	mapRef: RefObject<MapRef | null>
	bottomInset?: number
	operationId: string
	settings: MapSettingsControlProps
	measure: MeasureButton // On the desktop, its button is beside Calques (map-measure-panel.tsx)
}) {
	if (phone)
		return <PhoneMapControls {...{ mapRef, bottomInset, operationId, settings, measure }} />
	return <DesktopMapButtons {...{ operationId, settings, measure }} />
}
