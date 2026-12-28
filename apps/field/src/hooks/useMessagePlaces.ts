import { NavigationContext } from '@react-navigation/native'
import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useMemo } from 'react'

import type { LocationReading } from '../lib/location/types'
import { setMapPlaceRequest } from '../lib/map-place-request'
import type { KnownPoi, MapPlaceRequest } from '../lib/message-place'
import { useTRPC } from '../lib/trpc'

interface LatLon {
	lat: number
	lon: number
}

// What a place card or a mention needs, from queries the Map already keeps (no
// request of its own, so it works without network).
export interface MessagePlaces {
	reading: LatLon | null
	pois: ReadonlyMap<string, KnownPoi>
	poiColors: ReadonlyMap<string, string> // by POI Type
	visibleAssets: ReadonlyMap<string, LatLon> // the Moyens this phone shows on its map
	openPlace: (request: MapPlaceRequest) => void
}

export const MessagePlacesContext = createContext<MessagePlaces | null>(null)

export function useMessagePlacesContext(): MessagePlaces | null {
	return useContext(MessagePlacesContext)
}

export function useMessagePlaces(operationId: string, reading: LocationReading | null) {
	const trpc = useTRPC()
	const navigation = useContext(NavigationContext)
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { data: poiTypes } = useQuery(trpc.poiType.list.queryOptions({ operationId }))
	const { data: moyens } = useQuery(
		trpc.position.listMyOrganizationCurrentAssets.queryOptions({ operationId }),
	)
	const lat = reading?.lat
	const lon = reading?.lon
	return useMemo<MessagePlaces>(
		() => ({
			reading: lat !== undefined && lon !== undefined ? { lat, lon } : null,
			pois: new Map(
				(pois ?? []).flatMap((poi) =>
					poi.lat !== null && poi.lon !== null
						? [[poi.id, { id: poi.id, lat: poi.lat, lon: poi.lon, poiTypeId: poi.poiTypeId }]]
						: [],
				),
			),
			poiColors: new Map((poiTypes ?? []).map((type) => [type.id, type.color])),
			visibleAssets: new Map((moyens ?? []).map((m) => [m.assetId, { lat: m.lat, lon: m.lon }])),
			openPlace: (request) => {
				setMapPlaceRequest(request)
				navigation?.navigate('Map' as never)
			},
		}),
		[lat, lon, pois, poiTypes, moyens, navigation],
	)
}
