import { type RefObject, useEffect, useState } from 'react'
import type { TerraDraw } from 'terra-draw'

import { drawnVertexCount } from './phone-zone-draw'

/** Follows the vertex count while `active`. terra-draw only exists once the map has loaded,
 * which can come after « Dessiner » on a slow connection: until then, look again each frame. */
export function useDrawnVertexCount(terraDrawRef: RefObject<TerraDraw | null>, active: boolean) {
	const [count, setCount] = useState(0)
	useEffect(() => {
		setCount(0)
		if (!active) return
		let draw: TerraDraw | null = null
		let frame = 0
		const update = () => {
			if (draw) setCount(drawnVertexCount(draw))
		}
		const attach = () => {
			draw = terraDrawRef.current
			if (draw) draw.on('change', update)
			else frame = requestAnimationFrame(attach)
		}
		attach()
		return () => {
			cancelAnimationFrame(frame)
			draw?.off('change', update)
		}
	}, [terraDrawRef, active])
	return count
}
