import { memo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { MarkerEvent } from 'react-map-gl/maplibre'

import { ClusterAlarmSignal } from './asset-marker-badges-view'
import { PlainMarker } from './map-marker'

// One numbered point, a click zooms to the extent. `alarm` = an open Alerte.
export interface MarkerClusterPointViewProps {
	anchor: { lat: number; lon: number }
	count: number
	onZoom: () => void
	alarm?: boolean
	dimmed?: boolean
}

export const MarkerClusterPointView = memo(function MarkerClusterPointView({
	anchor,
	count,
	onZoom,
	alarm = false,
	dimmed = false,
}: MarkerClusterPointViewProps) {
	const { t } = useTranslation()
	const countLabel = t('workspace.map.markerGroupLabel', { count })
	const label = alarm ? `${countLabel}. ${t('workspace.map.markerGroupAlarm')}` : countLabel
	const handleClick = useCallback(
		(event: MarkerEvent<MouseEvent>) => {
			event.originalEvent.stopPropagation()
			onZoom()
		},
		[onZoom],
	)
	return (
		<PlainMarker longitude={anchor.lon} latitude={anchor.lat} onClick={handleClick}>
			<button
				type="button"
				data-testid="marker-cluster-point"
				aria-label={label}
				title={label}
				className={`relative flex size-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-primary text-xs font-semibold text-primary-foreground shadow-lg${dimmed ? ' opacity-40' : ''}`}
			>
				{count}
				{alarm && <ClusterAlarmSignal />}
			</button>
		</PlainMarker>
	)
})
