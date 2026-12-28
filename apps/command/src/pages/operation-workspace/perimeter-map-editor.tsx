import type { OperationPerimeter } from '@faufil/domain'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Layer, type MapRef, Marker, NavigationControl, Source } from 'react-map-gl/maplibre'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'

import { LocalizedMap as MapLibreMap } from '@/components/localized-map'
import { exposeMapForE2e } from '@/lib/e2e-map-handle'
import { MAP_STYLES } from '@/lib/map-styles'
import { formatPerimeterSize } from '@/lib/perimeter-draft'
import { perimeterToRectangleRing } from '@/lib/perimeter-geometry'
import { useStoredBasemap } from '@/lib/use-basemap-fallback'

import type { InitialMapFraming } from './initial-map-framing'
import {
	FRAME_COLOR,
	type PerimeterDrawSession,
	startPerimeterDrawSession,
} from './perimeter-draw-session'

type FallbackView = { lat: number; lon: number; zoom: number }
const FIT_PADDING = 40

function initialViewState(framing: InitialMapFraming, fallback: FallbackView) {
	if (framing.kind === 'bounds') {
		return {
			bounds: [
				[framing.sw.lon, framing.sw.lat],
				[framing.ne.lon, framing.ne.lat],
			] as [[number, number], [number, number]],
			fitBoundsOptions: { padding: FIT_PADDING },
		}
	}
	if (framing.kind === 'point') {
		return { longitude: framing.center.lon, latitude: framing.center.lat, zoom: framing.zoom }
	}
	return { longitude: fallback.lon, latitude: fallback.lat, zoom: fallback.zoom }
}

function perimeterFeature(perimeter: OperationPerimeter) {
	return {
		type: 'Feature' as const,
		geometry: { type: 'Polygon' as const, coordinates: [perimeterToRectangleRing(perimeter)] },
		properties: {},
	}
}

function boundsOf(map: MapRef): OperationPerimeter {
	const bounds = map.getBounds()
	return {
		west: bounds.getWest(),
		south: bounds.getSouth(),
		east: bounds.getEast(),
		north: bounds.getNorth(),
	}
}

function isInView(map: MapRef, perimeter: OperationPerimeter): boolean {
	const view = boundsOf(map)
	return (
		perimeter.west >= view.west &&
		perimeter.east <= view.east &&
		perimeter.south >= view.south &&
		perimeter.north <= view.north
	)
}

// The Périmètre on a map in Paramètres › Zone et itinéraires: four handles to resize
// it, the frame to move it, its size in km. With no Périmètre, a drag on the map draws one.
// `perimeter` is the draft: every change goes through `onChange`, only the card's
// « Enregistrer » saves. Read-only, the frame is a plain layer with nothing to grab.
export function PerimeterMapEditor({
	perimeter,
	framing,
	fallbackCenter,
	editable,
	onChange,
	onViewChange,
}: {
	perimeter: OperationPerimeter | null
	framing: InitialMapFraming
	fallbackCenter: FallbackView
	editable: boolean
	onChange: (perimeter: OperationPerimeter) => void
	onViewChange: (view: OperationPerimeter) => void
}) {
	const { t, i18n } = useTranslation()
	const styleId = useStoredBasemap()
	const mapRef = useRef<MapRef | null>(null)
	const sessionRef = useRef<PerimeterDrawSession | null>(null)
	const [loaded, setLoaded] = useState(false)
	const onChangeRef = useRef(onChange)
	onChangeRef.current = onChange

	// terra-draw binds to the raw maplibre-gl map once it has loaded.
	useEffect(() => {
		const map = mapRef.current?.getMap()
		if (!loaded || !editable || !map) return
		const session = startPerimeterDrawSession(new TerraDrawMapLibreGLAdapter({ map }), (next) =>
			onChangeRef.current(next),
		)
		sessionRef.current = session
		return () => {
			sessionRef.current = null
			session.stop()
		}
	}, [loaded, editable])

	// The draft changed from elsewhere (fields, « Proposer un cadre », « Annuler »): show
	// it, and bring it into view if it is off screen.
	useEffect(() => {
		sessionRef.current?.show(perimeter)
		const map = mapRef.current
		if (!loaded || !map || !perimeter || isInView(map, perimeter)) return
		map.fitBounds([perimeter.west, perimeter.south, perimeter.east, perimeter.north], {
			padding: FIT_PADDING,
			duration: 0,
		})
	}, [perimeter, loaded])

	return (
		<div className="relative h-[26rem] w-full" data-testid="perimeter-map">
			<MapLibreMap
				ref={mapRef}
				mapStyle={MAP_STYLES[styleId]}
				initialViewState={initialViewState(framing, fallbackCenter)}
				onLoad={() => {
					setLoaded(true)
					const map = mapRef.current
					if (!map) return
					exposeMapForE2e(map.getMap())
					onViewChange(boundsOf(map))
				}}
				onMoveEnd={() => {
					const map = mapRef.current
					if (map) onViewChange(boundsOf(map))
				}}
				aria-label={t('workspace.parametres.perimeterMapLabel')}
			>
				<NavigationControl showCompass={false} />
				{!editable && perimeter && (
					<Source id="perimeter-readonly" type="geojson" data={perimeterFeature(perimeter)}>
						<Layer
							id="perimeter-readonly-fill"
							type="fill"
							paint={{ 'fill-color': FRAME_COLOR, 'fill-opacity': 0.12 }}
						/>
						<Layer
							id="perimeter-readonly-line"
							type="line"
							paint={{ 'line-color': FRAME_COLOR, 'line-width': 2 }}
						/>
					</Source>
				)}
				{perimeter && (
					<Marker longitude={perimeter.west} latitude={perimeter.north} anchor="top-left">
						<span className="pointer-events-none m-2 block rounded-md bg-card px-2 py-1 text-xs font-medium text-foreground shadow-sm">
							{formatPerimeterSize(perimeter, i18n.language)}
						</span>
					</Marker>
				)}
			</MapLibreMap>
		</div>
	)
}
