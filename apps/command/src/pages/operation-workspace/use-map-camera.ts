import type { OperationPerimeter } from '@faufil/domain'
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import { loadLastViewedFraming } from '@/lib/map-preferences'

import { centerOnAsset } from './crew-shape-layer'
import { DEFAULT_MAP_CENTER } from './default-map-center'
import { resolveInitialMapFraming } from './initial-map-framing'
import { watchMapContainerResize } from './map-container-resize'
import type { LivePosition } from './operation-map-types'
import type { BoundingBox } from './poi-panel-filter'
import { isAtCenter } from './view-center'

type LatLon = { lat: number; lon: number }
type MaybeLatLon = { lat: number | null; lon: number | null }

// The camera moves the map makes on its own: the first framing, « Voir sur la
// carte », the zoom on a group, and the resize that keeps the canvas filled.
export function useMapCamera({
	mapRef,
	mapContainerRef,
	mapLoaded,
	operationId,
	initialCenter,
	initial,
	pois,
	perimeter,
	centeredAssetId,
	positions,
}: {
	mapRef: RefObject<MapRef | null>
	mapContainerRef: RefObject<HTMLDivElement | null>
	mapLoaded: boolean
	operationId: string
	initialCenter: LatLon | undefined
	initial: readonly LatLon[] | undefined
	pois: readonly MaybeLatLon[] | undefined
	perimeter: OperationPerimeter | null
	centeredAssetId: string | null
	positions: Record<string, LivePosition>
}) {
	const [locatePulseId, setLocatePulseId] = useState<string | null>(null)
	// Read inside the centering effect without making it re-run on every position
	// update (only an explicit new `centeredAssetId` should trigger a fly-to).
	const positionsRef = useRef(positions)
	positionsRef.current = positions

	// See map-container-resize.ts for why this is needed: maplibre-gl's
	// own resize tracking silently drops the first container-size entry it
	// observes, which left this map blank (no source caches instantiated) until
	// an unrelated later resize (window resize, sidebar toggle) happened to
	// arrive. Runs for the component's whole lifetime, past
	// `mapLoaded`, so it also self-corrects a size the map's constructor read
	// wrong at mount, whenever the browser gets around to reporting it.
	useEffect(() => {
		const container = mapContainerRef.current
		if (!container) return
		return watchMapContainerResize(container, () => mapRef.current?.resize())
	}, [mapRef, mapContainerRef])

	// first-load camera framing, in the priority order of initial-map-framing.ts
	// (Périmètre, Moyens/POI emprise, this device's last view), only while the URL carries no
	// viewport: a pan always wins, re-checked on every run. `hasAutoFramedRef` blocks a
	// second auto-frame but never latches on 'none': an empty Operation frames its first item.
	const hasAutoFramedRef = useRef(false)
	useEffect(() => {
		if (hasAutoFramedRef.current || !mapLoaded || initialCenter !== undefined) return
		if (initial === undefined || pois === undefined) return // still loading — wait for both
		const map = mapRef.current
		if (!map || !isAtCenter(map.getCenter(), DEFAULT_MAP_CENTER)) return

		const points = [
			...initial.map((position) => ({ lat: position.lat, lon: position.lon })),
			...pois
				.filter((poi): poi is LatLon => poi.lat !== null && poi.lon !== null)
				.map((poi) => ({ lat: poi.lat, lon: poi.lon })),
		]
		const framing = resolveInitialMapFraming({
			perimeter,
			points,
			lastViewed: loadLastViewedFraming(window.localStorage, operationId),
		})
		if (framing.kind === 'none') return // nothing to frame yet — keep the existing default

		hasAutoFramedRef.current = true
		if (framing.kind === 'point') {
			map.flyTo({
				center: [framing.center.lon, framing.center.lat],
				zoom: framing.zoom,
				duration: 0,
			})
		} else {
			map.fitBounds([framing.sw.lon, framing.sw.lat, framing.ne.lon, framing.ne.lat], {
				duration: 0,
			})
		}
	}, [mapRef, mapLoaded, initialCenter, initial, pois, perimeter, operationId])

	// "Voir sur la carte" — pan/zoom to the Asset (to every place of a dispersed crew
	// in « Forme »), then briefly scale up the pin (~1.2s) as a locate animation.
	useEffect(() => {
		if (!centeredAssetId) return
		const position = positionsRef.current[centeredAssetId]
		if (!position) return
		if (mapRef.current) centerOnAsset(mapRef.current, position)
		setLocatePulseId(centeredAssetId)
		const timeout = setTimeout(() => setLocatePulseId(null), 1200)
		return () => clearTimeout(timeout)
	}, [mapRef, centeredAssetId])

	// A click on a group-as-point zooms to its members' extent, same
	// fitBounds convention as the Zone "Localiser". No maxZoom cap: the fan
	// resumes on its own once the members stop touching on screen.
	const zoomToGroupExtent = useCallback(
		(bounds: BoundingBox) => {
			mapRef.current?.fitBounds([bounds.minLon, bounds.minLat, bounds.maxLon, bounds.maxLat], {
				padding: 60,
				duration: 800,
			})
		},
		[mapRef],
	)

	return { locatePulseId, zoomToGroupExtent }
}
