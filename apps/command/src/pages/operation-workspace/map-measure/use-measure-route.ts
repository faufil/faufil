import type { MapMeasureMode, MapMeasureRouteResult } from '@faufil/domain'
import { useEffect, useRef, useState } from 'react'

import {
	type MeasureMode,
	type PlacedPoint,
	measureIdentity,
	measureRouteKey,
} from './measure-model'

export const MEASURE_ROUTE_DEBOUNCE_MS = 300

export type RunMeasureRoute = (input: {
	mode: MapMeasureMode
	points: { lat: number; lon: number }[]
}) => Promise<MapMeasureRouteResult>

// On foot or by vehicle, one `mapMeasure.route` call 300 ms after the last click. The
// answer stays shown while a snapped Moyen moves and the next one is awaited; it is dropped
// as soon as the points or the mode change. A failed call reads as « Itinéraire indisponible ».
export function useMeasureRoute(
	mode: MeasureMode,
	placed: PlacedPoint[],
	run: RunMeasureRoute,
): MapMeasureRouteResult | null {
	const [answer, setAnswer] = useState<{ identity: string; result: MapMeasureRouteResult }>()
	const latest = useRef({ placed, run, call: 0 })
	latest.current.placed = placed
	latest.current.run = run
	const identity = measureIdentity(mode, placed)
	const key = mode === 'crow' || placed.length < 2 ? null : measureRouteKey(identity, placed)

	useEffect(() => {
		if (!key || mode === 'crow') return
		const call = ++latest.current.call
		const timer = setTimeout(() => {
			const points = latest.current.placed.map(({ lat, lon }) => ({ lat, lon }))
			const settle = (result: MapMeasureRouteResult) => {
				if (latest.current.call === call) setAnswer({ identity, result })
			}
			latest.current.run({ mode, points }).then(settle, () => settle({ status: 'unavailable' }))
		}, MEASURE_ROUTE_DEBOUNCE_MS)
		return () => clearTimeout(timer)
	}, [key, mode, identity])

	return key && answer?.identity === identity ? answer.result : null
}
