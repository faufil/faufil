import { formatDistanceMeters, haversineDistanceMeters } from '@faufil/domain'
import { useTranslation } from 'react-i18next'
import { Layer, Source, useMap } from 'react-map-gl/maplibre'

import { PlainMarker } from '../plain-marker'
import { INK, NO_CLICK } from './measure-ink'
import type { MeasureView } from './measure-tab'
import { type PhoneAim, usePhoneAim } from './use-phone-aim'

// Distance, or « Point sur la carte » before the point is placed: the phone aims with a viseur.
export function phoneAiming(measure: MeasureView): boolean {
	if (!measure.phone || !measure.active) return false
	if (measure.tab === 'distance') return true
	return measure.tab === 'between' && !!measure.between?.toward.waitingForClick
}

function line(from: { lat: number; lon: number }, to: { lat: number; lon: number }) {
	return {
		type: 'Feature' as const,
		properties: {},
		geometry: {
			type: 'LineString' as const,
			coordinates: [
				[from.lon, from.lat],
				[to.lon, to.lat],
			],
		},
	}
}

// From the last point to the viseur: a dashed line, and as the crow flies what the next leg adds.
function NextLeg({ measure, aim }: { measure: MeasureView; aim: PhoneAim }) {
	const { t, i18n } = useTranslation()
	const last = measure.placed.at(-1)
	if (!last || measure.tab !== 'distance') return null
	const to = aim.snap ?? aim.at
	const meters = haversineDistanceMeters(last, to)
	if (meters < 1) return null
	const mid = { lat: (last.lat + to.lat) / 2, lon: (last.lon + to.lon) / 2 }
	const distance = formatDistanceMeters(meters, i18n.language)
	return (
		<>
			<Source id="map-measure-aim-source" type="geojson" data={line(last, to)}>
				<Layer
					id="map-measure-aim-line"
					type="line"
					paint={{ 'line-color': INK, 'line-width': 2.5, 'line-dasharray': [2, 1.5] }}
				/>
			</Source>
			{measure.mode === 'crow' && (
				<PlainMarker longitude={mid.lon} latitude={mid.lat} style={NO_CLICK}>
					<span
						data-testid="map-measure-aim-leg"
						className="rounded-md bg-background px-1.5 py-0.5 text-sm font-semibold tabular-nums ring-2 ring-foreground"
					>
						{t('workspace.map.measure.phone.nextLeg', { distance })}
					</span>
				</PlainMarker>
			)}
		</>
	)
}

/** The viseur: a ring and four ticks, white-edged, over the middle of the visible map. */
function Crosshair({ x, y }: { x: number; y: number }) {
	const ticks = 'M28 2v13M28 41v13M2 28h13M41 28h13'
	return (
		<svg
			aria-hidden="true"
			data-testid="map-measure-crosshair"
			width="56"
			height="56"
			viewBox="0 0 56 56"
			fill="none"
			strokeLinecap="round"
			className="pointer-events-none absolute z-10"
			style={{ left: x - 28, top: y - 28 }}
		>
			<g stroke="#ffffff" strokeWidth="6">
				<circle cx="28" cy="28" r="13" />
				<path d={ticks} />
			</g>
			<g stroke={INK} strokeWidth="2.5">
				<circle cx="28" cy="28" r="13" />
				<path d={ticks} />
			</g>
			<circle cx="28" cy="28" r="2" fill={INK} />
		</svg>
	)
}

/** Must be a child of <MapLibreMap>. */
export function PhoneAimLayer({ measure }: { measure: MeasureView }) {
	const map = useMap().current?.getMap()
	const aim = usePhoneAim(map, measure.aim ?? [], phoneAiming(measure))
	if (!aim) return null
	return (
		<>
			<NextLeg measure={measure} aim={aim} />
			<Crosshair {...aim.crosshair} />
		</>
	)
}
