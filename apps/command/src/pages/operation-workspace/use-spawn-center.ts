import type { GeoPoint } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { defaultSpawnCenter } from '@/lib/fake-moyens-center'
import { loadLastViewedFraming } from '@/lib/map-preferences'
import { useTRPC } from '@/lib/trpc'

import { DEFAULT_MAP_CENTER } from './default-map-center'
import type { OperationRow } from './dialogs'

function lastViewedCenter(operationId: string): GeoPoint | null {
	try {
		const framing = loadLastViewedFraming(window.localStorage, operationId)
		return framing && { lat: framing.lat, lon: framing.lon }
	} catch {
		return null
	}
}

// The centre starts in the Opération's own area (its Périmètre, else its POI), once
// the POI are known; else where this device last viewed its map; the default map centre only
// when there is none of these.
export function useSpawnCenter(operation: OperationRow) {
	const trpc = useTRPC()
	const pois = useQuery(trpc.poi.list.queryOptions({ operationId: operation.id }))
	const [center, setCenter] = useState<GeoPoint | null>(null)
	useEffect(() => {
		if (center || pois.isPending) return
		const points = (pois.data ?? []).flatMap((poi) =>
			poi.lat !== null && poi.lon !== null ? [{ lat: poi.lat, lon: poi.lon }] : [],
		)
		setCenter(
			defaultSpawnCenter({ perimeter: operation.perimeter, points }) ??
				lastViewedCenter(operation.id) ??
				DEFAULT_MAP_CENTER,
		)
	}, [center, pois.isPending, pois.data, operation.perimeter, operation.id])
	return [center, setCenter] as const
}
