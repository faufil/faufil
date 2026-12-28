import { useQueries } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { formatClockTime } from '@/lib/operation-planned-end'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { setAssetTripDrawing } from '../asset-trip-drawing'
import { tripDurationLabel } from './asset-sheet-parts'
import {
	type TripDay,
	type TripDrawing,
	type TripView,
	extendPath,
	toTripView,
	tripDays,
} from './asset-sheet-trip-view'

type TripDetail = RouterOutputs['assetSheet']['getTrip']
type LonLat = [number, number]

export interface AssetTripsInput {
	operationId: string
	assetId: string
	// The day the list starts from: today, or the day a closed Operation ended.
	anchor: Date
	live: boolean
	position: { lat: number; lon: number; capturedAt: Date } | null
	colorFor: (dispatched: boolean) => string
}

export interface AssetTripsDay {
	day: TripDay
	trips: TripView[]
	loading: boolean
}

// The « Trajets » tab's reads: one `listTrips` per day shown, one `getTrip` for the
// chosen Trajet (or for each with « Tout afficher »). Publishes what the map draws and
// clears it when the tab closes.
export function useAssetTrips(input: AssetTripsInput) {
	const { operationId, assetId } = input
	const trpc = useTRPC()
	const [dayCount, setDayCount] = useState(1)
	const [chosenId, setChosenId] = useState<string | null>(null)
	const [showAll, setShowAll] = useState(false)
	const anchorDay = input.anchor.toDateString()
	// biome-ignore lint/correctness/useExhaustiveDependencies: the days change with the date, not the clock.
	const days = useMemo(() => tripDays(input.anchor, dayCount), [anchorDay, dayCount])

	const lists = useQueries({
		queries: days.map((day, k) => ({
			...trpc.assetSheet.listTrips.queryOptions({ operationId, assetId, ...day }),
			// Today's list catches a Trajet that ends or starts; positions extend the drawing.
			refetchInterval: input.live && k === 0 ? 60_000 : false,
		})),
	})
	const byDay: AssetTripsDay[] = days.map((day, k) => ({
		day,
		trips: (lists[k]?.data?.trips ?? []).map(toTripView),
		loading: !!lists[k]?.isPending,
	}))
	const trips = byDay.flatMap((entry) => entry.trips)
	// The most recent Trajet is open on arrival.
	const openId = chosenId ?? trips[0]?.id ?? null
	const drawnIds = showAll ? trips.map((trip) => trip.id) : openId ? [openId] : []
	const details = useQueries({
		queries: drawnIds.map((tripId) =>
			trpc.assetSheet.getTrip.queryOptions({ operationId, assetId, tripId }),
		),
	})
	const openIndex = drawnIds.indexOf(openId ?? '')
	const openDetail = openIndex >= 0 ? details[openIndex] : undefined
	const openTrip = trips.find((trip) => trip.id === openId) ?? null
	const tail = useLiveTail(openTrip, openDetail?.dataUpdatedAt ?? 0, input.position)
	const openPath = extendPath(openDetail?.data?.path ?? [], tail)

	const drawings = useDrawings(trips, drawnIds, details, openId, openPath, input.colorFor)
	const frameKey = `${showAll ? 'all' : openId}:${drawings.length}`
	useEffect(() => {
		setAssetTripDrawing(drawings.length > 0 ? { assetId, trips: drawings, frameKey } : null)
	}, [assetId, drawings, frameKey])
	useEffect(() => () => setAssetTripDrawing(null), [])

	return {
		days: byDay,
		empty: byDay.every((entry) => !entry.loading && entry.trips.length === 0),
		// The server says whether the Moyen reported before the oldest day shown.
		canLoadDayBefore: !!lists.at(-1)?.data?.hasEarlier,
		loadDayBefore: () => setDayCount((count) => count + 1),
		openId,
		openPath,
		openPlannedPath: openDetail?.data?.plannedPath ?? null,
		choose: (tripId: string) => {
			setChosenId(tripId)
			setShowAll(false)
		},
		showAll,
		toggleShowAll: () => setShowAll((value) => !value),
		// A past Trajet fades the Moyen's marker: it is no longer where the line ends.
		fadesMarker: !showAll && !!openTrip?.endedAt,
	}
}

// The readings received since the chosen Trajet in progress was read: it grows with each one.
function useLiveTail(
	trip: TripView | null,
	readAt: number,
	position: AssetTripsInput['position'],
): LonLat[] {
	const [tail, setTail] = useState<LonLat[]>([])
	const key = `${trip?.id}:${readAt}`
	const keyRef = useRef(key)
	const ongoing = !!trip && !trip.endedAt
	const lat = position?.lat
	const lon = position?.lon
	const capturedAt = position?.capturedAt.getTime() ?? 0
	useEffect(() => {
		if (keyRef.current !== key) {
			keyRef.current = key
			setTail([])
		}
		if (!ongoing || lat === undefined || lon === undefined || capturedAt <= readAt) return
		setTail((current) => {
			const last = current.at(-1)
			return last && last[0] === lon && last[1] === lat ? current : [...current, [lon, lat]]
		})
	}, [key, ongoing, readAt, lat, lon, capturedAt])
	return tail
}

function useDrawings(
	trips: TripView[],
	drawnIds: string[],
	details: { data?: TripDetail; dataUpdatedAt: number }[],
	openId: string | null,
	openPath: LonLat[][],
	colorFor: AssetTripsInput['colorFor'],
): TripDrawing[] {
	const { t, i18n } = useTranslation()
	const lang = i18n.language
	const key = JSON.stringify([
		trips.map((trip) => [trip.id, trip.endedAt?.getTime()]),
		drawnIds,
		details.map((d) => d.dataUpdatedAt),
		openPath.flat().length,
	])
	// biome-ignore lint/correctness/useExhaustiveDependencies: keyed on what is drawn, not on each render's arrays.
	return useMemo(
		() =>
			drawnIds.flatMap((tripId, k) => {
				const detail = details[k]?.data
				const trip = trips.find((candidate) => candidate.id === tripId)
				if (!detail || !trip) return []
				const pieces = tripId === openId ? openPath : detail.path
				const clock = (at: Date) => formatClockTime(at, lang)
				const first = pieces[0]?.[0]
				const last = pieces.at(-1)?.at(-1)
				const marks = [
					...(first ? [{ lon: first[0], lat: first[1], label: clock(trip.startedAt) }] : []),
					...trip.stops.map((stop) => ({
						lon: stop.at[0],
						lat: stop.at[1],
						label: t('workspace.assetSheet.stopMark', {
							time: clock(stop.startedAt),
							duration: tripDurationLabel(t, stop.durationSeconds),
						}),
					})),
					...trip.gaps.flatMap((gap, g) => {
						const at = pieces[g]?.at(-1)
						const seconds = (gap.endedAt.getTime() - gap.startedAt.getTime()) / 1000
						const label = t('workspace.assetSheet.gapMark', {
							duration: tripDurationLabel(t, seconds),
						})
						return at ? [{ lon: at[0], lat: at[1], label }] : []
					}),
					...(trip.endedAt && last
						? [{ lon: last[0], lat: last[1], label: clock(trip.endedAt) }]
						: []),
				]
				return [{ color: colorFor(trip.dispatched), pieces, planned: detail.plannedPath, marks }]
			}),
		[key, lang, openId],
	)
}
