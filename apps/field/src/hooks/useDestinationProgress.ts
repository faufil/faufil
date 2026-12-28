import { remainingRouteProgress } from '@faufil/domain'
import { formatTripDuration } from '@faufil/i18n'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { formatDistanceMeters, haversineDistanceMeters } from '../lib/geo'
import { buildPoiTypeById } from '../lib/poi-types'
import { useTRPC } from '../lib/trpc'

interface Destination {
	id: string
	poiTypeId: string
	lat: number
	lon: number
}

interface Props {
	operationId: string
	destination: Destination | null | undefined
	lastReading: { lat: number; lon: number } | null
	// Off the route without network, the time left is wrong until back on it.
	offRoute?: boolean
}

// What the « Moi » tab and the map card both show about the caller's destination:
// its POI Type, how far it is and the time left. One place, so the two screens cannot differ.
// With a route, distance and time both come from it; without one, the straight line
// and no time. Both queries are the ones each screen already polled (same keys, a cache hit).
export function useDestinationProgress(props: Props) {
	const { operationId, destination, lastReading, offRoute } = props
	const trpc = useTRPC()
	const { t, i18n } = useTranslation()
	const { data: poiTypes } = useQuery(trpc.poiType.list.queryOptions({ operationId }))
	const { data: routes } = useQuery(
		trpc.poiAssignment.listRoutes.queryOptions({ operationId }, { refetchInterval: 15_000 }),
	)
	const poiTypeById = useMemo(() => buildPoiTypeById(poiTypes), [poiTypes])

	if (!destination) {
		return { poiType: undefined, distanceMeters: null, distanceLabel: null, etaLabel: null }
	}
	const route = routes?.find((candidate) => candidate.poiAssignmentId === destination.id)
	// Straight line: the arrival zone is a circle around the POI, not a share of the route.
	const distanceMeters = lastReading ? haversineDistanceMeters(lastReading, destination) : null
	const progress = remainingRouteProgress(route, lastReading)
	const shownMeters = progress ? progress.distanceMeters : distanceMeters
	return {
		poiType: poiTypeById.get(destination.poiTypeId),
		distanceMeters,
		distanceLabel: shownMeters === null ? null : formatDistanceMeters(shownMeters, i18n.language),
		// « 4 min », shrinking as the route is travelled; null without a route.
		etaLabel: progress && !offRoute ? formatTripDuration(t, progress.durationSeconds) : null,
	}
}
