import { useEffect } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'

import type { RouterOutputs } from '@/lib/trpc'

import { zoneBoundingBox } from './poi-panel-filter'

type Poi = RouterOutputs['poi']['list'][number]
type Zone = RouterOutputs['zone']['list'][number]

function batchCoordinates(batchId: string, pois: Poi[], zones: Zone[]) {
	const lons: number[] = []
	const lats: number[] = []
	for (const poi of pois) {
		if (poi.importBatchId === batchId && poi.lat != null && poi.lon != null) {
			lats.push(poi.lat)
			lons.push(poi.lon)
		}
	}
	for (const zone of zones) {
		if (zone.importBatchId !== batchId) continue
		const bbox = zoneBoundingBox(zone.geometry)
		lats.push(bbox.minLat, bbox.maxLat)
		lons.push(bbox.minLon, bbox.maxLon)
	}
	return { lons, lats }
}

// The POI tab's "Cadrer sur le lot": a combined
// bbox over every POI + Zone the lot carries, same fitBounds shape as the
// POI panel's own single-Zone locate (operation-map.tsx). Reads the
// *unfiltered* `pois`/`zones` — framing a lot the operator just hid locally
// should still work; hiding only ever affects rendering, not this
// deliberate one-off navigation.
export function useFrameImportBatch({
	mapRef,
	pois,
	zones,
	frameImportBatchId,
	onFramed,
}: {
	frameImportBatchId: string | null
	onFramed: () => void
	mapRef: React.RefObject<MapRef | null>
	pois: Poi[] | undefined
	zones: Zone[] | undefined
}) {
	useEffect(() => {
		if (!frameImportBatchId) return
		const { lons, lats } = batchCoordinates(frameImportBatchId, pois ?? [], zones ?? [])
		if (lons.length > 0 && lats.length > 0) {
			mapRef.current?.fitBounds(
				[Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)],
				{ padding: 60, duration: 800 },
			)
		}
		onFramed()
	}, [frameImportBatchId, pois, zones, mapRef, onFramed])
}
