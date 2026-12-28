import type { DragEndEvent, DragMoveEvent } from '@dnd-kit/core'

import { type DropPlacement, placementFromRatio } from '@/lib/layer-tree/move'
import type { LayerRow } from '@/lib/layer-tree/tree'

import type { DropHint } from './layer-row'

// Reading a dnd-kit drag over the layer tree: where the dragged row
// would land, and whether hovering should open a closed Calque.

function dropPlacementOf(hint: DropHint, overRow: LayerRow): DropPlacement | null {
	if (hint.placement !== 'into') {
		return { type: hint.placement, siblingKind: overRow.kind, siblingId: overRow.id }
	}
	return overRow.kind === 'layer' ? { type: 'into', layerId: overRow.id } : null
}

export function dropOf(event: DragEndEvent, hint: DropHint | null) {
	const dragged = event.active.data.current?.row as LayerRow | undefined
	const overRow = event.over?.data.current?.row as LayerRow | undefined
	if (!dragged || !overRow || !hint || overRow.id === dragged.id) return null
	const placement = dropPlacementOf(hint, overRow)
	return placement ? { dragged, placement } : null
}

export function dragTargetOf(event: DragMoveEvent) {
	const { over, active } = event
	const dragged = active.data.current?.row as LayerRow | undefined
	const overRow = over?.data.current?.row as LayerRow | undefined
	const translated = active.rect.current.translated
	if (!over || !overRow || !dragged || !translated || overRow.id === dragged.id) return null
	const centre = translated.top + translated.height / 2
	const ratio = Math.min(1, Math.max(0, (centre - over.rect.top) / over.rect.height))
	const isLayer = overRow.kind === 'layer'
	const placement = placementFromRatio(ratio, isLayer, isLayer && overRow.expanded)
	return { overRow, placement }
}

export function opensOnHover(overRow: LayerRow, placement: DropHint['placement']): boolean {
	return placement === 'into' && overRow.kind === 'layer' && overRow.expandable && !overRow.expanded
}
