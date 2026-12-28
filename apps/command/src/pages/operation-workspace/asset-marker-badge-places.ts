import type { CSSProperties } from 'react'

// Offset from the marker's centre, in px, of each fixed-place badge's own centre.
export const STALE_AT = { x: 7.5, y: -7.5 }
// Sortie en solo, or the open Alerte in its place.
export const SOLO_AT = { x: -8, y: 8 }

export function centredAt(at: { x: number; y: number }): CSSProperties {
	return {
		left: `calc(50% + ${at.x}px)`,
		top: `calc(50% + ${at.y}px)`,
		transform: 'translate(-50%, -50%)',
	}
}
