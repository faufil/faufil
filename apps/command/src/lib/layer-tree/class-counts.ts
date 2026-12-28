import { collectLayerSubtreeIds, matchClass } from '@faufil/domain'

import type { WireLayerTree } from './types'

export interface ClassCounts {
	// Objets per class, in the order of the classes.
	perClass: number[]
	// « Autres » : the distinct values no class lists, and their Objets.
	otherValues: number
	otherObjects: number
	// « Sans valeur ».
	none: number
}

// How many Objets of the Calque and its sub-Calques fall in each class.
export function countClasses(
	tree: WireLayerTree,
	layerId: string,
	rule: { attribute: string; classes: { value: string }[] },
): ClassCounts {
	const subtree = collectLayerSubtreeIds(tree.layers, layerId)
	const perClass = rule.classes.map(() => 0)
	const otherValues = new Set<string>()
	let otherObjects = 0
	let none = 0
	for (const feature of tree.features) {
		if (!subtree.has(feature.layerId)) continue
		const match = matchClass(rule, feature.properties)
		if (match === 'none') none += 1
		else if (match === 'other') {
			otherObjects += 1
			otherValues.add(feature.properties[rule.attribute] as string)
		} else perClass[match] = (perClass[match] ?? 0) + 1
	}
	return { perClass, otherValues: otherValues.size, otherObjects, none }
}
