import { getPresenceTier, remainingRouteProgress } from '@faufil/domain'
import { formatAgeSince, formatTripDuration } from '@faufil/i18n'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { formatDistanceMeters, haversineDistanceMeters } from '../lib/geo'
import { type RouterOutputs, useTRPC } from '../lib/trpc'
import { useFieldRealtimeEvent } from './useFieldRealtimeEvent'

export type TargetAssetDestination = NonNullable<
	RouterOutputs['poiAssignment']['myCurrentTargetAsset']
>

type Translate = (key: string, options?: Record<string, unknown>) => string

// « Position il y a 2 min », « Position ancienne, il y a 12 min » past the shared freshness
// cutoff, or « Position inconnue ».
export function describeTargetPosition(
	t: Translate,
	destination: Pick<TargetAssetDestination, 'lastCapturedAt'>,
	now: Date = new Date(),
): string {
	if (!destination.lastCapturedAt) return t('field.destination.noPosition')
	const capturedAt = new Date(destination.lastCapturedAt)
	const age = formatAgeSince(t, capturedAt, now)
	return getPresenceTier(capturedAt) === 'stale'
		? t('field.destination.positionStale', { age })
		: t('field.destination.positionAge', { age })
}

// The caller's dispatch to another Moyen, read apart from `poiAssignment.myCurrent`
// (a POI only). Polled every 15 s so distance and trace follow a Moyen that moves, and
// refreshed at once on any dispatch event. Sharing the query key, the map and « Moi » agree.
// Distance and time left follow the same rule as a POI's (useDestinationProgress).
export function useTargetAssetDestination(
	operationId: string,
	lastReading: { lat: number; lon: number } | null,
) {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { t, i18n } = useTranslation()
	const query = trpc.poiAssignment.myCurrentTargetAsset.queryOptions(
		{ operationId },
		{ refetchInterval: 15_000 },
	)
	const { data: destination } = useQuery(query)
	const { data: routes } = useQuery(
		trpc.poiAssignment.listRoutes.queryOptions({ operationId }, { refetchInterval: 15_000 }),
	)
	useFieldRealtimeEvent((event) => {
		if (event.type.startsWith('poiAssignment.')) {
			void queryClient.invalidateQueries({ queryKey: query.queryKey })
		}
	})

	if (!destination) return null
	const target =
		destination.lat !== null && destination.lon !== null
			? { lat: destination.lat, lon: destination.lon }
			: null
	const route = routes?.find((candidate) => candidate.poiAssignmentId === destination.id)
	const progress = target ? remainingRouteProgress(route, lastReading) : null
	const meters = progress
		? progress.distanceMeters
		: target && lastReading
			? haversineDistanceMeters(lastReading, target)
			: null
	return {
		destination,
		target,
		title: t('field.destination.joinAsset', { name: destination.targetAssetName }),
		positionLabel: describeTargetPosition(t, destination),
		distanceLabel: meters === null ? null : formatDistanceMeters(meters, i18n.language),
		etaLabel: progress ? formatTripDuration(t, progress.durationSeconds) : null,
	}
}

export type TargetAssetTrip = NonNullable<ReturnType<typeof useTargetAssetDestination>>
