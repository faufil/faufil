import { type GeoPoint, type OperationPerimeter, circlePolygon } from '@faufil/domain'
import { useTranslation } from 'react-i18next'
import { Layer, Marker, NavigationControl, Source } from 'react-map-gl/maplibre'

import { LocalizedMap as MapLibreMap } from '@/components/localized-map'
import { Label } from '@/components/ui/label'
import { MAP_STYLES } from '@/lib/map-styles'
import { useStoredBasemap } from '@/lib/use-basemap-fallback'

import { FRAME_COLOR } from './perimeter-draw-session'

const CENTER_ZOOM = 13
const FIT_PADDING = 40

function initialViewState(center: GeoPoint, perimeter: OperationPerimeter | null | undefined) {
	if (perimeter) {
		return {
			bounds: [
				[perimeter.west, perimeter.south],
				[perimeter.east, perimeter.north],
			] as [[number, number], [number, number]],
			fitBoundsOptions: { padding: FIT_PADDING },
		}
	}
	return { longitude: center.lon, latitude: center.lat, zoom: CENTER_ZOOM }
}

interface CenterMapProps {
	center: GeoPoint
	// Null while the radius field holds something unreadable: the circle is left out.
	radiusMeters: number | null
	perimeter: OperationPerimeter | null | undefined
	disabled: boolean
	onChange: (center: GeoPoint) => void
}

// The centre of the fake Moyens, under its label; a grey box until it is known.
export function FakeMoyensCenterMap({
	center,
	...props
}: Omit<CenterMapProps, 'center'> & { center: GeoPoint | null }) {
	const { t } = useTranslation()
	return (
		<div className="flex flex-col gap-1.5">
			<Label>{t('workspace.parametres.fauxMoyens.spawn.center')}</Label>
			{center ? (
				<CenterMap center={center} {...props} />
			) : (
				<div className="h-72 w-full rounded-lg bg-muted" />
			)}
		</div>
	)
}

// On a map: a click or a drag of the pin moves the centre, and the circle shows where the
// Moyens will be scattered. Opens on the Périmètre when there is one.
function CenterMap({ center, radiusMeters, perimeter, disabled, onChange }: CenterMapProps) {
	const { t } = useTranslation()
	const styleId = useStoredBasemap()
	const area =
		radiusMeters !== null
			? { type: 'Feature' as const, geometry: circlePolygon(center, radiusMeters), properties: {} }
			: null

	return (
		<div
			className="relative h-72 w-full overflow-hidden rounded-lg border"
			data-testid="fake-moyens-center-map"
		>
			<MapLibreMap
				mapStyle={MAP_STYLES[styleId]}
				initialViewState={initialViewState(center, perimeter)}
				onClick={(event) => {
					if (!disabled) onChange({ lat: event.lngLat.lat, lon: event.lngLat.lng })
				}}
				aria-label={t('workspace.parametres.fauxMoyens.spawn.centerMap')}
			>
				<NavigationControl showCompass={false} />
				{area && (
					<Source id="fake-moyens-area" type="geojson" data={area}>
						<Layer
							id="fake-moyens-area-fill"
							type="fill"
							paint={{ 'fill-color': FRAME_COLOR, 'fill-opacity': 0.12 }}
						/>
						<Layer
							id="fake-moyens-area-line"
							type="line"
							paint={{ 'line-color': FRAME_COLOR, 'line-width': 2 }}
						/>
					</Source>
				)}
				<Marker
					longitude={center.lon}
					latitude={center.lat}
					draggable={!disabled}
					onDragEnd={(event) => onChange({ lat: event.lngLat.lat, lon: event.lngLat.lng })}
				/>
			</MapLibreMap>
		</div>
	)
}
