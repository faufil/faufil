import {
	type DragEndEvent,
	type DragMoveEvent,
	type DragStartEvent,
	PointerSensor,
	useSensor,
	useSensors,
} from '@dnd-kit/core'
import { useRef, useState } from 'react'

import type { DropPlacement } from '@/lib/layer-tree/move'
import type { LayerRow } from '@/lib/layer-tree/tree'

import type { DropHint } from './layer-row'
import { dragTargetOf, dropOf, opensOnHover } from './layer-tree-drag'

// The tree's drag and drop: the drop hint under the pointer, the row being dragged
// (for the overlay), a closed Calque opening after half a second of hover, and the
// drop itself handed to `onDrop`.
export function useTreeDrag(
	expand: (layerId: string) => void,
	onDrop: (dragged: LayerRow, placement: DropPlacement) => void,
) {
	const [dropHint, setDropHint] = useState<DropHint | null>(null)
	const [draggedRow, setDraggedRow] = useState<LayerRow | null>(null)
	const hoverOpen = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null)
	const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

	function clearHoverOpen() {
		if (hoverOpen.current) clearTimeout(hoverOpen.current.timer)
		hoverOpen.current = null
	}

	function reset() {
		setDropHint(null)
		setDraggedRow(null)
		clearHoverOpen()
	}

	function onDragMove(event: DragMoveEvent) {
		const target = dragTargetOf(event)
		if (!target) {
			setDropHint(null)
			clearHoverOpen()
			return
		}
		const { overRow, placement } = target
		setDropHint({ overId: overRow.id, placement })

		if (!opensOnHover(overRow, placement)) {
			clearHoverOpen()
		} else if (hoverOpen.current?.id !== overRow.id) {
			clearHoverOpen()
			const id = overRow.id
			hoverOpen.current = { id, timer: setTimeout(() => expand(id), 500) }
		}
	}

	function onDragEnd(event: DragEndEvent) {
		const drop = dropOf(event, dropHint)
		reset()
		if (drop) onDrop(drop.dragged, drop.placement)
	}

	return {
		sensors,
		dropHint,
		draggedRow,
		handlers: {
			onDragStart: (event: DragStartEvent) =>
				setDraggedRow((event.active.data.current?.row as LayerRow) ?? null),
			onDragMove,
			onDragEnd,
			onDragCancel: reset,
		},
	}
}
