import type { AssetSheetEvent, AssetSheetStatus } from '@faufil/domain'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useTRPC } from '@/lib/trpc'

import { setAssetTripDrawing } from '../asset-trip-drawing'
import {
	type HistoryFilter,
	type TraceLine,
	bandLayout,
	colorTrace,
	filterKinds,
	hereMark,
	isVisibleUnder,
	positionAt,
	toEvent,
	toSegment,
	toTracePoint,
} from './asset-sheet-history-view'
import { tripDays } from './asset-sheet-trip-view'

export interface AssetHistoryInput {
	operationId: string
	assetId: string
	// The day shown: today, or the day a closed Operation ended.
	anchor: Date
	live: boolean
	now: Date
	// Stable across renders: the trace is coloured again only when it changes.
	colorOf: (status: AssetSheetStatus | null) => string
}

const DAY_MS = 24 * 60 * 60 * 1000
const LIVE_MS = 30_000

// « Historique »'s reads: the day's statuses, the events page by page,
// the day's trace drawn light on the map, and where the Moyen was at the chosen event.
export function useAssetHistory(input: AssetHistoryInput) {
	const { operationId, assetId, live } = input
	const trpc = useTRPC()
	const { t, i18n } = useTranslation()
	const [filter, setFilter] = useState<HistoryFilter>('all')
	const [chosen, setChosen] = useState<AssetSheetEvent | null>(null)
	const anchorDay = input.anchor.toDateString()
	// biome-ignore lint/correctness/useExhaustiveDependencies: the day changes with the date, not the clock.
	const day = useMemo(
		() => tripDays(input.anchor, 1)[0] ?? { since: input.anchor, until: input.anchor },
		[anchorDay],
	)
	const refetchInterval = live ? LIVE_MS : false

	const segments = useQuery({
		...trpc.assetSheet.statusSegments.queryOptions({ operationId, assetId, ...day }),
		refetchInterval,
	})
	const pages = useInfiniteQuery({
		...trpc.assetSheet.listEvents.infiniteQueryOptions(
			{ operationId, assetId, kinds: filterKinds(filter) },
			{
				getNextPageParam: (page) =>
					page.nextCursor ? { ...page.nextCursor, at: new Date(page.nextCursor.at) } : undefined,
			},
		),
		refetchInterval,
	})
	const daySegments = useMemo(() => (segments.data ?? []).map(toSegment), [segments.data])
	// From the day's first status to now (or to the end of a closed day): the server spreads
	// its points over the window it is asked, so a whole day would thin a short one away.
	const traceSince = daySegments[0]?.startedAt ?? day.since
	const trace = useQuery({
		...trpc.position.listHistory.queryOptions({
			operationId,
			assetId,
			since: traceSince,
			...(live ? {} : { until: day.until }),
			stepMinutes: 0,
		}),
		enabled: segments.isSuccess,
		refetchInterval,
	})
	// The last position known at the chosen event, read to the second: the day's trace is thinned.
	const chosenAt = chosen?.at ?? null
	const at = useQuery({
		...trpc.position.listHistory.queryOptions({
			operationId,
			assetId,
			since: new Date((chosenAt?.getTime() ?? 0) - DAY_MS),
			until: chosenAt ?? new Date(0),
			stepMinutes: 0,
		}),
		enabled: chosenAt !== null,
	})

	const events = useMemo(
		() => pages.data?.pages.flatMap((page) => page.events.map(toEvent)) ?? [],
		[pages.data],
	)
	const band = useMemo(() => bandLayout(daySegments, day, input.now), [daySegments, day, input.now])
	const { colorOf } = input
	const lines = useMemo(() => {
		return colorTrace((trace.data?.points ?? []).map(toTracePoint), daySegments, colorOf)
	}, [trace.data, daySegments, colorOf])
	const here = useMemo(() => {
		if (!chosenAt || !at.data) return null
		const known = at.data.points.map(toTracePoint)
		const point = positionAt(known, chosenAt)
		return point ? hereMark(t, chosenAt, point, i18n.language) : null
	}, [chosenAt, at.data, t, i18n.language])

	usePublishDrawing(assetId, day.since, lines, here)

	return {
		band,
		events,
		state: pages.isError
			? ('error' as const)
			: pages.isPending
				? ('loading' as const)
				: ('ready' as const),
		hasMore: !!pages.hasNextPage,
		loadMore: () => {
			if (!pages.isFetchingNextPage) pages.fetchNextPage()
		},
		filter,
		// Changing filter keeps the chosen line while its kind is still shown.
		setFilter: (next: HistoryFilter) => {
			setFilter(next)
			if (chosen && !isVisibleUnder(next, chosen.kind)) setChosen(null)
		},
		selectedId: chosen?.id ?? null,
		// Choosing the line again clears it.
		select: (event: AssetSheetEvent) =>
			setChosen((current) => (current?.id === event.id ? null : event)),
		here,
	}
}

function usePublishDrawing(
	assetId: string,
	daySince: Date,
	lines: TraceLine[],
	here: { lat: number; lon: number; label: string } | null,
) {
	useEffect(() => {
		const trips = lines.map((line) => ({ ...line, planned: null, marks: [] }))
		if (trips.length === 0 && !here) {
			setAssetTripDrawing(null)
			return
		}
		// Framed once for the day, not at each new position or each choice.
		setAssetTripDrawing({
			assetId,
			trips,
			frameKey: `history:${daySince.getTime()}`,
			light: true,
			here,
		})
	}, [assetId, daySince, lines, here])
	useEffect(() => () => setAssetTripDrawing(null), [])
}
