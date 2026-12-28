import {
	MAP_MEASURE_MAX_ASSETS,
	MAP_MEASURE_ROUTED_PAGE,
	type MapMeasureTarget,
} from '@faufil/domain'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { BetweenAsset, BetweenMode } from './between-assets-model'
import type { MeasureLookup } from './measure-model'
import {
	type LatLon,
	type MeasureTarget,
	holdOrder,
	resolveTarget,
	towardRows,
} from './toward-target-model'
import { type RunTowardTimes, useTowardTravelTimes } from './use-toward-travel-times'

const ALL: MeasureTarget = { kind: 'all' }

function wireTarget(target: MeasureTarget): MapMeasureTarget | null {
	if (target.kind === 'poi') return { kind: 'poi', poiId: target.id }
	if (target.kind === 'asset') return { kind: 'asset', assetId: target.id }
	if (target.kind === 'point' && target.at) return { kind: 'point', ...target.at }
	return null
}

// « Entre moyens » toward a target: what « Vers » points at, the Moyens ranked toward
// it, 20 at a time, and the order held while the pointer is on the list.
export function useTowardTarget(options: {
	open: boolean
	visible: boolean
	mode: BetweenMode
	assets: BetweenAsset[]
	lookup: MeasureLookup
	// The POI « Vers » offers: those placed on the map.
	pois: { id: string; name: string; lat: number | null; lon: number | null }[] | undefined
	run: RunTowardTimes
}) {
	const { open, mode, assets, lookup } = options
	const [target, setTarget] = useState<MeasureTarget>(ALL)
	const [limit, setLimit] = useState(MAP_MEASURE_ROUTED_PAGE)
	const [pointerOnList, setPointerOnList] = useState(false)
	const reset = useCallback(() => setTarget(ALL), [])
	useEffect(() => {
		if (open) return
		reset()
		setPointerOnList(false)
	}, [open, reset])
	// A new target starts with 20 again.
	const choose = useCallback((next: MeasureTarget) => {
		setTarget(next)
		setLimit(MAP_MEASURE_ROUTED_PAGE)
	}, [])

	// A Moyen aimed at must be shown on the map: hidden by a filter, it is no longer a target.
	const shownLookup = useMemo(
		() => ({ ...lookup, asset: (id: string) => assets.find((asset) => asset.id === id) }),
		[lookup, assets],
	)
	const aimed = target.kind === 'all' ? null : target
	const resolved = aimed ? resolveTarget(aimed, shownLookup) : null
	const gone = resolved === 'gone'
	useEffect(() => {
		if (gone) reset()
	}, [gone, reset])
	// The same object while the target stays put: the rows are ranked again only when it moves.
	const [lat, lon] = resolved && resolved !== 'gone' ? [resolved.lat, resolved.lon] : [null, null]
	const at = useMemo(() => (lat === null || lon === null ? null : { lat, lon }), [lat, lon])

	const travel = useTowardTravelTimes({
		enabled:
			open &&
			options.visible &&
			mode === 'travel' &&
			!!at &&
			assets.length <= MAP_MEASURE_MAX_ASSETS,
		assets,
		target: at ? wireTarget(target) : null,
		targetAt: at,
		run: options.run,
	})
	const targetAssetId = target.kind === 'asset' ? target.id : undefined
	const ranked = useMemo(
		() => (at ? towardRows({ mode, assets, at, entries: travel.entries, targetAssetId }) : []),
		[mode, assets, at, travel.entries, targetAssetId],
	)
	// The order shown, kept while the pointer is on the list.
	const shownIds = useRef<string[]>([])
	const rows = useMemo(
		() => (pointerOnList ? holdOrder(ranked, shownIds.current) : ranked),
		[pointerOnList, ranked],
	)
	useEffect(() => {
		shownIds.current = rows.map((row) => row.asset.id)
	}, [rows])

	const pois = useMemo(
		() => (options.pois ?? []).filter((poi) => poi.lat !== null && poi.lon !== null),
		[options.pois],
	)
	// The same array while nothing changes: the map's labels are built from it.
	const shown = useMemo(
		() => (mode === 'travel' ? rows : rows.slice(0, limit)),
		[mode, rows, limit],
	)
	const more = mode === 'travel' ? travel.more : rows.length > limit
	return {
		target,
		setTarget: choose,
		pois,
		// The point or the place aimed at, `null` for « Tous les moyens » or before the click.
		at,
		waitingForClick: target.kind === 'point' && !target.at,
		loading: mode === 'travel' && !!at && travel.entries === null,
		rows: shown,
		more,
		showMore: () =>
			mode === 'travel' ? travel.showMore() : setLimit((n) => n + MAP_MEASURE_ROUTED_PAGE),
		placePoint: (point: LatLon) => choose({ kind: 'point', at: point }),
		setPointerOnList,
	}
}

export type TowardTarget = ReturnType<typeof useTowardTarget>
