import { MAP_MEASURE_AREA_MAX_ASSETS, type MapMeasureAreaMinutes } from '@faufil/domain'
import { useEffect, useRef, useState } from 'react'

import type { AccessAreasResult } from './access-area-model'
import { type BetweenAsset, movedEnough } from './between-assets-model'
import { BETWEEN_DEBOUNCE_MS } from './use-between-travel-times'

export type RunAccessAreas = (input: {
	assetIds: string[]
	minutes: MapMeasureAreaMinutes[]
}) => Promise<AccessAreasResult>

// A zone still computed: the server keeps it 15 s for whoever asks again.
export const AREA_PENDING_MS = 3_000
// The server gives a Moyen a new zone at most once a minute.
export const AREA_FOLLOW_MS = 60_000
// A failed call (limit reached, no network) is tried again later.
export const AREA_RETRY_MS = 10_000

const pending = (result: AccessAreasResult) => result.unions.some((union) => !union.complete)

// `mapMeasure.accessAreas` for the ticked Moyens and durations. Asked again every few
// seconds while a zone is pending; then, with « Suivre les moyens », once a minute if
// a Moyen moved enough. Unticked, the zones stay where they are. Nothing is asked while
// `enabled` is false (tab closed, page hidden). `result` belongs to `key`: the
// previous answer stays shown while the next is awaited.
export function useAccessAreaCalls(input: {
	enabled: boolean
	assets: BetweenAsset[]
	assetIds: string[]
	minutes: MapMeasureAreaMinutes[]
	follow: boolean
	run: RunAccessAreas
}) {
	const { enabled, assetIds, minutes } = input
	const [loaded, setLoaded] = useState<{ key: string; result: AccessAreasResult } | null>(null)
	const key = `${assetIds.join(',')}|${minutes.join(',')}`
	const latest = useRef(input)
	latest.current = input
	const asked = assetIds.length > 0 && assetIds.length <= MAP_MEASURE_AREA_MAX_ASSETS

	useEffect(() => {
		if (!enabled || !asked) return
		let timer: ReturnType<typeof setTimeout> | undefined
		let stopped = false
		let sent = new Map<string, BetweenAsset>()
		const ids = key.split('|')[0]?.split(',') ?? []
		const tracked = () => latest.current.assets.filter((asset) => ids.includes(asset.id))
		const later = (ms: number, check?: () => boolean) => {
			timer = setTimeout(() => (check && !check() ? later(ms, check) : ask()), ms)
		}
		const ask = () => {
			const { run, assetIds, minutes } = latest.current
			sent = new Map(tracked().map((asset) => [asset.id, asset]))
			run({ assetIds, minutes }).then(
				(result) => {
					if (stopped) return
					setLoaded({ key, result })
					if (pending(result)) later(AREA_PENDING_MS)
					else later(AREA_FOLLOW_MS, () => latest.current.follow && movedEnough(tracked(), sent))
				},
				() => !stopped && later(AREA_RETRY_MS),
			)
		}
		later(BETWEEN_DEBOUNCE_MS)
		return () => {
			stopped = true
			clearTimeout(timer)
		}
	}, [enabled, asked, key])

	const current = asked && loaded ? loaded : null
	return { result: current?.result ?? null, fresh: current?.key === key }
}
