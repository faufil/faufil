import { MAP_MEASURE_MAX_ASSETS } from '@faufil/domain'
import { useEffect, useRef, useState } from 'react'

import type { RouterOutputs } from '@/lib/trpc'

import { type BetweenAsset, type TravelMatrix, movedEnough } from './between-assets-model'

// As it crosses the wire: `positionAt` arrives as a string.
type TravelTimesResult = RouterOutputs['mapMeasure']['travelTimes']
export type RunTravelTimes = (assetIds: string[]) => Promise<TravelTimesResult>

export const BETWEEN_DEBOUNCE_MS = 300

// The cadence the server allows: every 30 s up to 30 Moyens, every 60 s beyond.
export function travelTimesCadenceMs(assetCount: number): number {
	return assetCount <= 30 ? 30_000 : 60_000
}

function unavailableFor(assetIds: string[]): TravelMatrix {
	return { assetIds, rows: assetIds.map(() => ({ status: 'unavailable' })) }
}

// « Temps de trajet » toward « Tous les moyens »: one `mapMeasure.travelTimes` call
// when the tab opens or the Moyens shown change, then at a fixed cadence only if a Moyen
// moved enough. Nothing is asked while `enabled` is false (tab closed, page hidden). The
// last answer stays shown while the next is awaited: no blinking.
export function useBetweenTravelTimes({
	open,
	enabled,
	assets,
	run,
}: {
	// The tab is shown: its answer is dropped once it closes.
	open: boolean
	enabled: boolean
	assets: BetweenAsset[]
	run: RunTravelTimes
}): { matrix: TravelMatrix | null; tooMany: boolean } {
	const [matrix, setMatrix] = useState<TravelMatrix | null>(null)
	const latest = useRef({ assets, run, call: 0, sent: new Map<string, BetweenAsset>(), sentAt: 0 })
	latest.current.assets = assets
	latest.current.run = run
	const tooMany = assets.length > MAP_MEASURE_MAX_ASSETS
	const idsKey = assets.map((asset) => asset.id).join(',')
	const cadence = travelTimesCadenceMs(assets.length)
	useEffect(() => {
		if (open) return
		setMatrix(null)
		latest.current.sent = new Map()
	}, [open])

	useEffect(() => {
		if (!enabled || tooMany || idsKey === '') return
		const send = () => {
			const state = latest.current
			const call = ++state.call
			const ids = state.assets.map((asset) => asset.id)
			state.sent = new Map(state.assets.map((asset) => [asset.id, asset]))
			state.sentAt = Date.now()
			const settle = (result: TravelTimesResult | null) => {
				if (state.call !== call) return
				if (!result) return setMatrix(unavailableFor(ids))
				if (result.status === 'matrix') {
					setMatrix({ assetIds: result.assets.map((row) => row.assetId), rows: result.rows })
				}
			}
			state.run(ids).then(settle, () => settle(null))
		}
		// Back to « Temps de trajet » or to the page with the same Moyens, nowhere new: the last
		// answer still holds until the cadence says otherwise.
		const first = setTimeout(() => {
			const { assets, sent, sentAt } = latest.current
			const fresh = Date.now() - sentAt < cadence && sent.size === assets.length
			if (!fresh || movedEnough(assets, sent)) send()
		}, BETWEEN_DEBOUNCE_MS)
		const tick = setInterval(() => {
			if (movedEnough(latest.current.assets, latest.current.sent)) send()
		}, cadence)
		return () => {
			clearTimeout(first)
			clearInterval(tick)
		}
	}, [enabled, tooMany, idsKey, cadence])

	return { matrix, tooMany }
}
