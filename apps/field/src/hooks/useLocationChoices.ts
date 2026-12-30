import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { type LocationChoices, resolveLocationChoices } from '../lib/location-choices'
import type { LocationReading } from '../lib/location/types'
import { useTRPC } from '../lib/trpc'

interface Options {
	operationId: string
	query: string
	reading: LocationReading | null
	isPaused: boolean
	ownAssetId: string | null
}

// « Joindre un lieu »'s rows, from the queries the Map and the roster already keep on the
// phone: without network the sheet lists what was last known.
export function useLocationChoices(options: Options) {
	const { operationId, query, reading, isPaused, ownAssetId } = options
	const trpc = useTRPC()
	const { i18n } = useTranslation()
	const { data: pois } = useQuery(trpc.poi.list.queryOptions({ operationId }))
	const { data: poiTypes } = useQuery(trpc.poiType.list.queryOptions({ operationId }))
	const { data: positions } = useQuery(
		trpc.position.listMyOrganizationCurrentAssets.queryOptions({ operationId }),
	)
	const { data: roster } = useQuery(
		trpc.assignment.listMyOrganizationRoster.queryOptions({ operationId }),
	)
	const typeById = useMemo(
		() => new Map((poiTypes ?? []).map((type) => [type.id, type])),
		[poiTypes],
	)
	const choices = useMemo<LocationChoices>(
		() =>
			resolveLocationChoices({
				query,
				reading,
				isPaused,
				ownAssetId,
				pois: (pois ?? []).flatMap((poi) =>
					poi.lat !== null && poi.lon !== null
						? [
								{
									id: poi.id,
									name: poi.name,
									icon: typeById.get(poi.poiTypeId ?? '')?.icon ?? null,
									poiTypeId: poi.poiTypeId,
									lat: poi.lat,
									lon: poi.lon,
								},
							]
						: [],
				),
				positions: positions ?? [],
				roster: roster ?? [],
				locale: i18n.language,
			}),
		[query, reading, isPaused, ownAssetId, pois, typeById, positions, roster, i18n.language],
	)
	return { choices, poiColor: (poiTypeId: string | null) => typeById.get(poiTypeId ?? '')?.color }
}
