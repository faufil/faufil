import type { RefObject } from 'react'
import { type MapRef, NavigationControl } from 'react-map-gl/maplibre'

import { MapLayersPopover } from '../map-layers-popover'
import type { MapSettingsControlProps } from '../map-settings-content'
import { MapSettingsPopover } from '../map-settings-popover'
import { PhoneCompass } from './phone-compass'
import { PhoneMapControls } from './phone-map-controls'

// Where the map's controls part between the layouts (`phone`: use-phone-map.ts):
// the desktop ones from 768 px up, as they were, the phone ones below.

/** Inside the map: the zoom buttons and the compass, or the compass alone once turned. */
export function MapCompass({ phone }: { phone: boolean }) {
	return phone ? <PhoneCompass /> : <NavigationControl />
}

/** Over the map: Réglages and Calques at the top left, or the phone's three round buttons. */
export function MapControls({
	phone,
	mapRef,
	bottomInset = 0,
	operationId,
	settings,
}: {
	phone: boolean
	mapRef: RefObject<MapRef | null>
	bottomInset?: number
	operationId: string
	settings: MapSettingsControlProps
}) {
	if (phone) return <PhoneMapControls {...{ mapRef, bottomInset, operationId, settings }} />
	return (
		<>
			<MapSettingsPopover {...settings} />
			<MapLayersPopover operationId={operationId} />
		</>
	)
}
