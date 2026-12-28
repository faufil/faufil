import type { ZoneGeometry } from '@faufil/domain'
import { type RefObject, useEffect, useRef } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import { type BoundingBox, groupBoundingBox, zoneBoundingBox } from './poi-panel-filter'
import { type LocateTarget, POINT_ZOOM } from './use-map-locate'

interface LocateTargetInput {
	mapRef: RefObject<MapRef | null>
	locateTarget: LocateTarget | null
	pois: { id: string; lat: number | null; lon: number | null }[] | undefined
	zones: { id: string; geometry: ZoneGeometry }[] | undefined
}

export function useLocateTarget({ mapRef, locateTarget, pois, zones }: LocateTargetInput) {
	// Apart from the effect below: a bare point must not fly again on a POI or Zone refetch,
	// nor when the time travel replay hands it back. 'pan' keeps the zoom.
	const flownRef = useRef<LocateTarget | null>(null)
	useEffect(() => {
		const map = mapRef.current
		if (!map || !locateTarget || flownRef.current === locateTarget) return
		if (locateTarget.kind !== 'point' && locateTarget.kind !== 'pan') return
		flownRef.current = locateTarget
		const center: [number, number] = [locateTarget.lon, locateTarget.lat]
		if (locateTarget.kind === 'point') map.flyTo({ center, zoom: POINT_ZOOM, duration: 800 })
		else if (!map.getBounds().contains(center)) map.easeTo({ center, duration: 600 })
	}, [mapRef, locateTarget])

	// The POI panel's own "Localiser": a Point flies to its coordinates
	// (same zoom/duration as the Asset locate); a Zone frames its bbox so a Zone bigger than the
	// viewport ends fully visible. No locate pulse, by design.
	useEffect(() => {
		if (locateTarget?.kind === 'poi') {
			const poi = (pois ?? []).find((candidate) => candidate.id === locateTarget.id)
			if (!poi || poi.lat == null || poi.lon == null) return
			mapRef.current?.flyTo({ center: [poi.lon, poi.lat], zoom: 14, duration: 800 })
			return
		}
		const bbox = frameOf(locateTarget, zones)
		if (!bbox) return
		mapRef.current?.fitBounds([bbox.minLon, bbox.minLat, bbox.maxLon, bbox.maxLat], {
			padding: 60,
			duration: 800,
			// A one-POI Tournée must not zoom to the street.
			...(locateTarget?.kind === 'points' && { maxZoom: POINT_ZOOM + 2 }),
		})
	}, [mapRef, locateTarget, pois, zones])
}

function frameOf(
	target: LocateTarget | null,
	zones: LocateTargetInput['zones'],
): BoundingBox | null {
	if (target?.kind === 'points') return groupBoundingBox(target.points)
	if (target?.kind !== 'zone') return null
	const zone = (zones ?? []).find((candidate) => candidate.id === target.id)
	return zone ? zoneBoundingBox(zone.geometry) : null
}
