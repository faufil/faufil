// (mockup 2601-rejeu-suivi/01) — the replayed track, coloured by sending, network
// (when measured), battery or accuracy, a gap of more than 3 minutes dotted. Touching the map moves the shared cursor
// to the nearest point; the label in the corner says when it was taken and received.
import 'maplibre-gl/dist/maplibre-gl.css'
import { computeMapFraming } from '@faufil/domain'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Layer, type MapRef, Source } from 'react-map-gl/maplibre'

import { LocalizedMap as MapLibreMap } from '@/components/localized-map'
import { MAP_STYLES } from '@/lib/map-styles'
import {
	REPLAY_COLOR_MODES,
	type ReplayColorMode,
	type ReplayViewPoint,
	SENDING_COLORS,
	buildTrackFeatures,
	formatReplayDuration,
} from '@/lib/phone-replay-view'
import { useStoredBasemap } from '@/lib/use-basemap-fallback'
import { cn } from '@/lib/utils'

import { Legend } from './phone-replay-map-legend'

const key = 'instanceAdmin.replay.map'

function nearestByPosition(points: readonly ReplayViewPoint[], lat: number, lon: number): number {
	let best = 0
	let bestDistance = Number.POSITIVE_INFINITY
	points.forEach((point, index) => {
		const distance = (point.lat - lat) ** 2 + (point.lon - lon) ** 2
		if (distance < bestDistance) {
			best = index
			bestDistance = distance
		}
	})
	return best
}

function pointCollection(points: (ReplayViewPoint | undefined)[]) {
	return {
		type: 'FeatureCollection' as const,
		features: points.flatMap((point) =>
			point
				? [
						{
							type: 'Feature' as const,
							properties: {},
							geometry: { type: 'Point' as const, coordinates: [point.lon, point.lat] },
						},
					]
				: [],
		),
	}
}

function CursorLabel({ point }: { point: ReplayViewPoint }) {
	const { t, i18n } = useTranslation()
	const time = new Intl.DateTimeFormat(i18n.language, { timeStyle: 'medium' })
	return (
		<div className="absolute top-3 left-3 rounded-md border bg-background/95 px-3 py-2 text-sm shadow-sm">
			<p className="text-lg font-semibold tabular-nums">{time.format(point.capturedAt)}</p>
			<p className="tabular-nums">
				{t(`${key}.received`, { time: time.format(point.receivedAt) })}
			</p>
			<p className="font-medium tabular-nums">
				{t(`${key}.lag`, { lag: formatReplayDuration(t, point.lagSeconds) })}
			</p>
		</div>
	)
}

export function PhoneReplayMap({
	points,
	cursorIndex,
	onPick,
}: {
	points: readonly ReplayViewPoint[]
	cursorIndex: number | null
	onPick: (index: number) => void
}) {
	const { t } = useTranslation()
	const mapRef = useRef<MapRef>(null)
	const [loaded, setLoaded] = useState(false)
	const [mode, setMode] = useState<ReplayColorMode>('sending')
	const mapStyle = MAP_STYLES[useStoredBasemap()]
	const track = useMemo(() => buildTrackFeatures(points, mode), [points, mode])
	const start = useMemo(() => pointCollection([points[0]]), [points])
	const cursorPoint = cursorIndex === null ? undefined : points[cursorIndex]
	const cursor = useMemo(() => pointCollection([cursorPoint]), [cursorPoint])
	const modes = REPLAY_COLOR_MODES.filter(
		(m) => m !== 'network' || points.some((p) => p.phone?.network),
	)

	useEffect(() => {
		const map = mapRef.current
		if (!loaded || !map || points.length === 0) return
		const framing = computeMapFraming(points.map(({ lat, lon }) => ({ lat, lon })))
		if (framing.kind === 'point') {
			map.jumpTo({ center: [framing.center.lon, framing.center.lat], zoom: 15 })
		} else if (framing.kind === 'bounds') {
			map.fitBounds([framing.sw.lon, framing.sw.lat, framing.ne.lon, framing.ne.lat], {
				duration: 0,
				padding: 48,
			})
		}
	}, [loaded, points])

	return (
		<div className="relative h-[420px] w-full overflow-hidden rounded-xl border">
			<MapLibreMap
				ref={mapRef}
				mapStyle={mapStyle}
				initialViewState={{ longitude: 0, latitude: 0, zoom: 1 }}
				attributionControl={{ compact: true }}
				onLoad={() => setLoaded(true)}
				onClick={(event) => {
					if (points.length > 0)
						onPick(nearestByPosition(points, event.lngLat.lat, event.lngLat.lng))
				}}
			>
				<Source id="replay-track" type="geojson" data={track}>
					<Layer
						id="replay-track-line"
						type="line"
						filter={['==', ['get', 'gap'], false]}
						layout={{ 'line-cap': 'round', 'line-join': 'round' }}
						paint={{ 'line-color': ['get', 'color'], 'line-width': 4 }}
					/>
					<Layer
						id="replay-track-gap"
						type="line"
						filter={['==', ['get', 'gap'], true]}
						paint={{ 'line-color': SENDING_COLORS.none, 'line-width': 3, 'line-dasharray': [1, 2] }}
					/>
				</Source>
				<Source id="replay-start" type="geojson" data={start}>
					<Layer
						id="replay-start-point"
						type="circle"
						paint={{
							'circle-radius': 6,
							'circle-color': '#ffffff',
							'circle-stroke-width': 3,
							'circle-stroke-color': '#1d1b19',
						}}
					/>
				</Source>
				<Source id="replay-cursor" type="geojson" data={cursor}>
					<Layer
						id="replay-cursor-point"
						type="circle"
						paint={{
							'circle-radius': 8,
							'circle-color': SENDING_COLORS.late,
							'circle-stroke-width': 3,
							'circle-stroke-color': '#ffffff',
						}}
					/>
				</Source>
			</MapLibreMap>
			{cursorPoint && <CursorLabel point={cursorPoint} />}
			<fieldset className="absolute top-3 right-3 flex gap-1 rounded-md border bg-background/95 p-1 text-sm shadow-sm">
				<legend className="sr-only">{t(`${key}.colorBy`)}</legend>
				{modes.map((value) => (
					<button
						key={value}
						type="button"
						aria-pressed={mode === value}
						onClick={() => setMode(value)}
						className={cn(
							'rounded px-3 py-1 font-medium',
							mode === value ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
						)}
					>
						{t(`${key}.mode.${value}`)}
					</button>
				))}
			</fieldset>
			<Legend mode={mode} points={points} />
		</div>
	)
}
