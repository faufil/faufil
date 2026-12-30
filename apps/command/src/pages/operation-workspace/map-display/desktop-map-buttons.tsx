import { useCallback, useEffect, useState } from 'react'

import { MapLayersPopover } from '../map-layers-popover'
import type { MeasureButton } from '../phone/phone-map-controls'
import { MapDisplayControl } from './map-display-panel'
import type { MapSettingsControlProps } from './map-settings-props'

// « Affichage de la carte », « Calques » and « Mesurer » never open over one another.
export function DesktopMapButtons({
	operationId,
	settings,
	measure,
}: {
	operationId: string
	settings: MapSettingsControlProps
	measure: MeasureButton
}) {
	const [displayOpen, setDisplayOpen] = useState(false)
	const closeDisplay = useCallback(() => setDisplayOpen(false), [])
	useEffect(() => {
		if (measure.active) setDisplayOpen(false)
	}, [measure.active])
	function toggleDisplay() {
		if (!displayOpen && measure.active) measure.toggle()
		setDisplayOpen(!displayOpen)
	}
	return (
		<>
			<MapDisplayControl
				open={displayOpen}
				onToggle={toggleDisplay}
				onClose={closeDisplay}
				settings={settings}
			/>
			<MapLayersPopover operationId={operationId} onOpen={closeDisplay} />
		</>
	)
}
