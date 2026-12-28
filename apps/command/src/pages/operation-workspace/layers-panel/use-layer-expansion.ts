import { useCallback, useEffect, useRef, useState } from 'react'

import { ancestorLayerIds } from '@/lib/layer-tree/tree'
import type { WireLayerTree } from '@/lib/layer-tree/types'

// Which Calques of the tree are open: the roots the first time the tree arrives,
// then the path down to an Objet picked on the map.
export function useLayerExpansion(tree: WireLayerTree | undefined, selectedId: string | null) {
	const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set())

	const initialised = useRef(false)
	useEffect(() => {
		if (!tree || initialised.current) return
		initialised.current = true
		setExpandedIds(new Set(tree.layers.filter((l) => l.parentLayerId === null).map((l) => l.id)))
	}, [tree])

	useEffect(() => {
		if (!tree || !selectedId) return
		const path = ancestorLayerIds(tree, selectedId)
		if (path.length === 0) return
		setExpandedIds((current) =>
			path.every((id) => current.has(id)) ? current : new Set([...current, ...path]),
		)
	}, [tree, selectedId])

	const expand = useCallback((layerId: string) => {
		setExpandedIds((current) => new Set([...current, layerId]))
	}, [])

	const toggleExpand = useCallback((layerId: string) => {
		setExpandedIds((current) => {
			const next = new Set(current)
			if (!next.delete(layerId)) next.add(layerId)
			return next
		})
	}, [])

	return { expandedIds, expand, toggleExpand }
}
