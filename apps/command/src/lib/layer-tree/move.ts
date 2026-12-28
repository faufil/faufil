import type { MoveLayerItemInput } from '@faufil/domain'
import { wouldCreateLayerCycle } from '@faufil/domain'

import type { WireLayerTree as LayerTree } from './types'

// One place turns a gesture (drop on a row, drop between two rows,
// Maj + arrow, « Déplacer vers… ») into the `layer.move` input, so the three
// paths cannot disagree. `kind` is the dragged item's kind.

export interface MoveSubject {
	kind: MoveLayerItemInput['kind']
	id: string
}

export type DropPlacement =
	// Into a Calque, as its last child.
	| { type: 'into'; layerId: string | null }
	// Right before / after a sibling row.
	| { type: 'before'; siblingKind: MoveSubject['kind']; siblingId: string }
	| { type: 'after'; siblingKind: MoveSubject['kind']; siblingId: string }

function parentOf(tree: LayerTree, kind: MoveSubject['kind'], id: string): string | null {
	if (kind === 'layer') return tree.layers.find((l) => l.id === id)?.parentLayerId ?? null
	if (kind === 'feature') return tree.features.find((f) => f.id === id)?.layerId ?? null
	return tree.sources.find((s) => s.id === id)?.layerId ?? null
}

// Ids of the dragged item's kind sharing `parentId`, in display order.
function siblingIds(tree: LayerTree, kind: MoveSubject['kind'], parentId: string | null): string[] {
	if (kind === 'layer') {
		return tree.layers.filter((l) => l.parentLayerId === parentId).map((l) => l.id)
	}
	if (kind === 'feature') {
		return tree.features.filter((f) => f.layerId === parentId).map((f) => f.id)
	}
	return tree.sources.filter((s) => s.layerId === parentId).map((s) => s.id)
}

// Where a drop lands on the row under the pointer, from how far down the row
// the pointer is (0 = top edge, 1 = bottom edge). A Calque has a middle band
// that means « dedans »; below an open Calque, « après » reads as its first
// child, so it also means « dedans ».
export function placementFromRatio(
	ratio: number,
	overIsLayer: boolean,
	overIsOpenLayer: boolean,
): 'before' | 'after' | 'into' {
	if (!overIsLayer) return ratio < 0.5 ? 'before' : 'after'
	if (ratio < 0.25) return 'before'
	if (ratio > 0.75) return overIsOpenLayer ? 'into' : 'after'
	return 'into'
}
// null = the drop is not allowed (cycle, Objet at the root, same place).
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one drop decision, the refusals below depend on the parent and rank computed above
export function planMove(
	tree: LayerTree,
	subject: MoveSubject,
	placement: DropPlacement,
): MoveLayerItemInput | null {
	let parentLayerId: string | null
	let index: number | undefined

	if (placement.type === 'into') {
		parentLayerId = placement.layerId
	} else {
		// A sibling of another kind (an Objet next to a Calque) shares its parent;
		// the rank is only meaningful among the dragged kind.
		parentLayerId = parentOf(tree, placement.siblingKind, placement.siblingId)
		if (placement.siblingKind === subject.kind) {
			const others = siblingIds(tree, subject.kind, parentLayerId).filter((id) => id !== subject.id)
			const at = others.indexOf(placement.siblingId)
			index = at < 0 ? undefined : placement.type === 'before' ? at : at + 1
		}
	}

	if (subject.kind === 'feature' && parentLayerId === null) return null
	if (subject.kind === 'layer' && wouldCreateLayerCycle(tree.layers, subject.id, parentLayerId)) {
		return null
	}

	const currentParent = parentOf(tree, subject.kind, subject.id)
	if (parentLayerId === currentParent && index === undefined && placement.type === 'into') {
		const own = siblingIds(tree, subject.kind, parentLayerId)
		if (own[own.length - 1] === subject.id) return null
	}
	return {
		kind: subject.kind,
		id: subject.id,
		parentLayerId,
		...(index === undefined ? {} : { index }),
	}
}

// Maj + ↑/↓: swap with the neighbour among the same kind and parent.
export function planKeyboardMove(
	tree: LayerTree,
	subject: MoveSubject,
	direction: 'up' | 'down',
): MoveLayerItemInput | null {
	const parentLayerId = parentOf(tree, subject.kind, subject.id)
	const ids = siblingIds(tree, subject.kind, parentLayerId)
	const at = ids.indexOf(subject.id)
	const target = direction === 'up' ? at - 1 : at + 1
	if (at < 0 || target < 0 || target >= ids.length) return null
	return { kind: subject.kind, id: subject.id, parentLayerId, index: target }
}

// Calques where `subject` may be moved to (the « Déplacer vers… » submenu):
// never itself nor a descendant.
export function moveTargets(tree: LayerTree, subject: MoveSubject): string[] {
	return tree.layers
		.filter((layer) => {
			if (subject.kind !== 'layer') return true
			return layer.id !== subject.id && !wouldCreateLayerCycle(tree.layers, subject.id, layer.id)
		})
		.map((layer) => layer.id)
}
