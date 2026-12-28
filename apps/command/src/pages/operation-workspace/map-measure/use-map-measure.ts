import { useMutation } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { MapLayerMouseEvent } from 'react-map-gl/maplibre'

import { useTRPC } from '@/lib/trpc'

import { useEscapeToDismiss } from '../use-escape-to-dismiss'
import {
	type MeasureLookup,
	type MeasureMode,
	type MeasurePoint,
	addPoint,
	measureSummary,
	placePoints,
} from './measure-model'
import { type RunMeasureRoute, useMeasureRoute } from './use-measure-route'

type Options = {
	// Not in the Rejeu, on a public link, a closed Operation, for the
	// Observateur, nor under 768 px.
	available: boolean
	// A Zone, Calque or Périmètre drawing is open: « Mesurer » closes, and the reverse.
	drawSessionOpen: boolean
	closeDrawSessions: () => void
	// Escape closes an open context menu first.
	menuOpen: boolean
	lookup: MeasureLookup
	run: RunMeasureRoute
}

export function useMapMeasureState({
	available,
	drawSessionOpen,
	closeDrawSessions,
	menuOpen,
	lookup,
	run,
}: Options) {
	const [open, setOpen] = useState(false)
	const [mode, setMode] = useState<MeasureMode>('crow')
	const [points, setPoints] = useState<MeasurePoint[]>([])

	const close = useCallback(() => {
		setOpen(false)
		setPoints([])
	}, [])
	const toggle = useCallback(() => {
		if (open) return close()
		closeDrawSessions()
		setOpen(true)
	}, [open, close, closeDrawSessions])
	useEffect(() => {
		if (open && (drawSessionOpen || !available)) close()
	}, [open, drawSessionOpen, available, close])
	useEscapeToDismiss(open && !menuOpen, close)

	const add = useCallback(
		(point: MeasurePoint) => setPoints((current) => addPoint(current, point)),
		[],
	)
	const placed = useMemo(() => placePoints(points, lookup), [points, lookup])
	const route = useMeasureRoute(mode, placed, run)
	const active = open && available

	return {
		available,
		active,
		mode,
		setMode,
		placed,
		summary: measureSummary(mode, placed, route),
		toggle,
		pick: active ? add : null,
		addMapPoint: (event: MapLayerMouseEvent) =>
			add({ kind: 'map', lat: event.lngLat.lat, lon: event.lngLat.lng }),
		removeLast: () => setPoints((current) => current.slice(0, -1)),
		clear: () => setPoints([]),
	}
}

export type MapMeasure = ReturnType<typeof useMapMeasureState>

// The server call, bound to the Operation.
export function useMeasureRouteCall(operationId: string): RunMeasureRoute {
	const trpc = useTRPC()
	const { mutateAsync } = useMutation(trpc.mapMeasure.route.mutationOptions())
	return useCallback((input) => mutateAsync({ operationId, ...input }), [mutateAsync, operationId])
}
