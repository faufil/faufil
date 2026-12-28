import { MAP_MEASURE_ROUTED_PAGE, type MapMeasureTarget } from '@faufil/domain'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { RouterOutputs } from '@/lib/trpc'

import { type BetweenAsset, movedEnough } from './between-assets-model'
import type { LatLon, TowardEntry } from './toward-target-model'
import { BETWEEN_DEBOUNCE_MS, travelTimesCadenceMs } from './use-between-travel-times'

type TravelTimesResult = RouterOutputs['mapMeasure']['travelTimes']
export type RunTowardTimes = (input: {
	assetIds: string[]
	target: MapMeasureTarget
	cursor: number
}) => Promise<TravelTimesResult>

type Page = { entries: TowardEntry[]; nextCursor: number | null }
// `targetKey`: the answer stays shown while the next is awaited, unless the target changed.
type Loaded = Page & { targetKey: string }

function merge(before: TowardEntry[], page: TowardEntry[]): TowardEntry[] {
	const seen = new Set(before.map((entry) => entry.assetId))
	return [...before, ...page.filter((entry) => !seen.has(entry.assetId))]
}

// « Temps de trajet » toward a target: the server ranks every Moyen and routes 20 of
// them per page. Pages are asked one after the other: the server replaces a person's request
// still waiting by the newer one. The pages asked for are asked again at a fixed
// cadence when a Moyen or the target moved enough, or when the last answer never came
// (`superseded`). A failure reads as « Itinéraire indisponible »: a POI or a Moyen aimed at
// that is gone is caught by `useTowardTarget`, from the lists the map already has.
export function useTowardTravelTimes(input: {
	enabled: boolean
	assets: BetweenAsset[]
	// `null`: « Tous les moyens », or the point still waits for its click.
	target: MapMeasureTarget | null
	// Where the target is now: a Moyen aimed at moves.
	targetAt: LatLon | null
	run: RunTowardTimes
}) {
	const { enabled, assets, target, targetAt } = input
	const [loaded, setLoaded] = useState<Loaded | null>(null)
	const targetKey = target ? JSON.stringify(target) : ''
	const key = target ? `${targetKey}|${assets.map((asset) => asset.id).join(',')}` : ''
	const tracked = targetAt ? [...assets, { id: '', name: '', ...targetAt, stale: false }] : assets
	const sent = new Map<string, BetweenAsset>()
	const latest = useRef({ ...input, targetKey, tracked, call: 0, pages: 1, sent })
	Object.assign(latest.current, input, { targetKey, tracked })
	const state = latest.current

	// From `cursor`, `pages` pages, one after the other. `null`: a newer request took over.
	const fetchPages = useCallback(async (cursor: number | null, pages: number) => {
		const { assets, target, run } = latest.current
		if (!target) return null
		const assetIds = assets.map((asset) => asset.id)
		let page: Page = { entries: [], nextCursor: cursor }
		for (let n = 0; n < pages && page.nextCursor !== null; n++) {
			const result = await run({ assetIds, target, cursor: page.nextCursor })
			if (result.status !== 'target') return null // superseded, or too many
			page = { entries: merge(page.entries, result.assets), nextCursor: result.nextCursor }
		}
		return page
	}, [])

	// `from`: add the next page to it; otherwise every page asked for, from the first.
	const load = useCallback(
		(from: Loaded | null) => {
			const call = ++state.call
			const { targetKey, tracked } = state
			const done = (entries: TowardEntry[], nextCursor: number | null) => {
				state.sent = new Map(tracked.map((asset) => [asset.id, asset]))
				setLoaded({ targetKey, entries, nextCursor })
			}
			fetchPages(from ? from.nextCursor : 0, from ? 1 : state.pages).then(
				(page) => {
					if (state.call !== call || !page) return
					done(from ? merge(from.entries, page.entries) : page.entries, page.nextCursor)
				},
				() => {
					if (state.call !== call) return
					done(
						state.assets.map((asset) => ({ assetId: asset.id, status: 'unavailable' })),
						null,
					)
				},
			)
		},
		[fetchPages, state],
	)

	const current = target && loaded?.targetKey === targetKey ? loaded : null
	const cadence = travelTimesCadenceMs(assets.length)
	useEffect(() => {
		if (!enabled || key === '') return
		const first = setTimeout(() => load(null), BETWEEN_DEBOUNCE_MS)
		const tick = setInterval(() => {
			if (movedEnough(latest.current.tracked, state.sent)) load(null)
		}, cadence)
		return () => {
			clearTimeout(first)
			clearInterval(tick)
		}
	}, [enabled, key, cadence, load, state])
	// A new target starts again from the first page.
	useEffect(() => {
		if (targetKey) state.pages = 1
	}, [targetKey, state])

	return {
		entries: current?.entries ?? null,
		more: current?.nextCursor != null,
		showMore: () => {
			if (!current) return
			state.pages = Math.ceil(current.entries.length / MAP_MEASURE_ROUTED_PAGE) + 1
			load(current)
		},
	}
}
