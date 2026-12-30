import type { Map as MapLibre } from 'maplibre-gl'
import { useEffect, useState } from 'react'

import { type AimCandidate, snapTarget } from './measure-aim'

export type PhoneAim = {
	at: { lat: number; lon: number } // The middle of the visible map
	crosshair: { x: number; y: number } // The same place on screen, in px from the map's corner
	snap: AimCandidate | null
}

// Where the viseur is as the map moves. The map's bottom padding follows the panel
// (use-map-bottom-inset.ts), so its center is the middle of the part still visible.
// Read once per frame at most, in the component that shows it: not in the map's own render.
export function usePhoneAim(
	map: MapLibre | undefined,
	candidates: readonly AimCandidate[],
	enabled: boolean,
): PhoneAim | null {
	const [aim, setAim] = useState<PhoneAim | null>(null)
	useEffect(() => {
		if (!map || !enabled) {
			setAim(null)
			return
		}
		let frame = 0
		const read = () => {
			frame = 0
			const center = map.getCenter()
			const { x, y } = map.project(center)
			const project = (c: AimCandidate) => map.project([c.lon, c.lat])
			setAim({
				at: { lat: center.lat, lon: center.lng },
				crosshair: { x, y },
				snap: snapTarget(candidates, project, { x, y }),
			})
		}
		const onMove = () => {
			if (!frame) frame = requestAnimationFrame(read)
		}
		read()
		map.on('move', onMove)
		map.on('resize', onMove)
		return () => {
			cancelAnimationFrame(frame)
			map.off('move', onMove)
			map.off('resize', onMove)
		}
	}, [map, candidates, enabled])
	return aim
}
