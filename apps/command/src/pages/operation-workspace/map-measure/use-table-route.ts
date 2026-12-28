import type { AssetTypeProfile, MapMeasureMode } from '@faufil/domain'
import { useEffect, useRef, useState } from 'react'

import type { BetweenAsset, BetweenMode } from './between-assets-model'
import type { RunMeasureRoute } from './use-measure-route'

// The trip of the case hovered in the table: asked 200 ms after the pointer stays on
// it, then kept. The case itself keeps the matrix's value; the map only draws the way.
export const TABLE_ROUTE_DELAY_MS = 200

export type TableCellRef = { fromId: string; toId: string }

// What the map draws for the hovered case: the itinerary once known, a straight line before,
// as the crow flies, or for a drone or a boat.
export type TableRouteLine = {
	from: BetweenAsset
	to: BetweenAsset
	coordinates: [number, number][]
	routed: boolean
}

// `mapMeasure.route` knows on foot and by vehicle. A heavy vehicle takes the car's way: the
// case says its own time, the line only shows where it goes.
function routeMode(profile: AssetTypeProfile | undefined): MapMeasureMode | null {
	if (profile === 'pedestrian') return 'foot'
	if (profile === 'vehicle' || profile === 'heavy_vehicle') return 'car'
	return null
}

// Both ends rounded to about 10 m: a Moyen that barely moved keeps its trip.
const at = (asset: BetweenAsset) => `${asset.lat.toFixed(4)},${asset.lon.toFixed(4)}`

export function tableRouteKey(from: BetweenAsset, to: BetweenAsset): string | null {
	const mode = routeMode(from.profile)
	return mode && `${mode}|${from.id}@${at(from)}>${to.id}@${at(to)}`
}

function straight(from: BetweenAsset, to: BetweenAsset): [number, number][] {
	return [
		[from.lon, from.lat],
		[to.lon, to.lat],
	]
}

export function useTableRoute(
	cell: TableCellRef | null,
	mode: BetweenMode,
	assets: BetweenAsset[],
	run: RunMeasureRoute,
): TableRouteLine | null {
	const cache = useRef(new Map<string, [number, number][] | null>())
	const [, setVersion] = useState(0)
	const runRef = useRef(run)
	runRef.current = run
	const from = cell && assets.find((asset) => asset.id === cell.fromId)
	const to = cell && assets.find((asset) => asset.id === cell.toId)
	const key = mode === 'travel' && from && to ? tableRouteKey(from, to) : null

	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` holds both ends and their place.
	useEffect(() => {
		if (!key || !from || !to || cache.current.has(key)) return
		const routeOf = routeMode(from.profile)
		if (!routeOf) return
		const points = [from, to].map(({ lat, lon }) => ({ lat, lon }))
		let live = true
		const timer = setTimeout(() => {
			const keep = (coordinates: [number, number][] | null) => {
				cache.current.set(key, coordinates)
				if (live) setVersion((n) => n + 1)
			}
			runRef.current({ mode: routeOf, points }).then(
				(result) => {
					const legs = result.status === 'ok' ? result.legs : []
					const line = legs.flatMap((leg) => leg.geometry.coordinates)
					keep(line.length > 1 ? line : null)
				},
				() => keep(null),
			)
		}, TABLE_ROUTE_DELAY_MS)
		return () => {
			live = false
			clearTimeout(timer)
		}
	}, [key])

	if (!from || !to) return null
	const routed = key ? cache.current.get(key) : null
	return routed
		? { from, to, coordinates: routed, routed: true }
		: { from, to, coordinates: straight(from, to), routed: false }
}
