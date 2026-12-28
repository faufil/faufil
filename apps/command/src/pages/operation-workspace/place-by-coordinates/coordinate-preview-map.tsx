import type { GeoPoint } from '@faufil/domain'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { type MapRef, Marker } from 'react-map-gl/maplibre'

import { LocalizedMap } from '@/components/localized-map'
import { MAP_STYLES } from '@/lib/map-styles'
import { useStoredBasemap } from '@/lib/use-basemap-fallback'

import { DEFAULT_MAP_CENTER } from '../default-map-center'

const ZOOM = 13

// The point read, on a map, before « Placer le Moyen »; the Moyen's position on the
// map now in grey beside it. The map follows the point as the text changes.
export function CoordinatePreviewMap({
	point,
	current,
	dot = false,
}: {
	point: GeoPoint | null
	current: GeoPoint | null
	// The Moyen's dot of screens 07-09 (docs/design-refs/2322-sms) instead of a pin.
	dot?: boolean
}) {
	const { t } = useTranslation()
	const styleId = useStoredBasemap()
	const map = useRef<MapRef>(null)
	const center = point ?? current ?? DEFAULT_MAP_CENTER

	const lat = point?.lat
	const lon = point?.lon
	useEffect(() => {
		if (lat !== undefined && lon !== undefined) map.current?.easeTo({ center: [lon, lat] })
	}, [lat, lon])

	return (
		<div
			className="relative h-48 w-full overflow-hidden rounded-lg border"
			data-testid="coordinate-preview-map"
		>
			<LocalizedMap
				ref={map}
				mapStyle={MAP_STYLES[styleId]}
				initialViewState={{ longitude: center.lon, latitude: center.lat, zoom: ZOOM }}
				aria-label={t('workspace.equipes.byCoordinates.map')}
			>
				{current && <Marker longitude={current.lon} latitude={current.lat} color="#8a8a8a" />}
				{point &&
					(dot ? (
						<Marker longitude={point.lon} latitude={point.lat}>
							<span className="flex size-11 items-center justify-center rounded-full border-4 border-white bg-primary shadow-md">
								<span className="size-3 rounded-full bg-white" />
							</span>
						</Marker>
					) : (
						<Marker longitude={point.lon} latitude={point.lat} />
					))}
			</LocalizedMap>
		</div>
	)
}
