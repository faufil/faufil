import { type RefObject, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

// Past this many pixels a press on a marker is a drag attempt, not a click.
const DRAG_ATTEMPT_PX = 4
const MARKER_SELECTOR = '[data-testid="asset-marker"], [data-testid="poi-marker"]'
export const TERRAIN_DRAG_TOAST_ID = 'terrain-drag-blocked'

// Markers can't be dragged in 3D (map-marker.tsx). Someone who tries gets a short
// message and a way out, instead of a marker that silently won't move.
export function useTerrainDragNotice({
	containerRef,
	active,
	onSwitchTo2d,
}: {
	containerRef: RefObject<HTMLElement | null>
	active: boolean
	onSwitchTo2d: () => void
}) {
	const { t } = useTranslation()
	useEffect(() => {
		const container = containerRef.current
		if (!container || !active) return
		let start: { x: number; y: number } | null = null
		const handleDown = (event: PointerEvent) => {
			const onMarker = event.target instanceof Element && event.target.closest(MARKER_SELECTOR)
			start = onMarker && event.button === 0 ? { x: event.clientX, y: event.clientY } : null
		}
		const handleMove = (event: PointerEvent) => {
			if (!start) return
			if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_ATTEMPT_PX) return
			start = null
			toast(t('workspace.map.terrain.dragBlocked'), {
				id: TERRAIN_DRAG_TOAST_ID,
				action: { label: t('workspace.map.terrain.switchTo2d'), onClick: onSwitchTo2d },
			})
		}
		const handleUp = () => {
			start = null
		}
		container.addEventListener('pointerdown', handleDown)
		window.addEventListener('pointermove', handleMove)
		window.addEventListener('pointerup', handleUp)
		return () => {
			container.removeEventListener('pointerdown', handleDown)
			window.removeEventListener('pointermove', handleMove)
			window.removeEventListener('pointerup', handleUp)
		}
	}, [containerRef, active, onSwitchTo2d, t])
}
