import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { applyStylePreview, calqueFocusLayerIds } from '@/lib/layer-tree/calque-focus'
import { useTRPC } from '@/lib/trpc'

import { useLayerLinks } from './layers-panel/linked/use-layer-links'
import { useOptionalOperationWorkspace } from './workspace-context'

// The layer tree as this workstation's map draws it: with
// the style being typed in a Calque's settings (never saved until « Enregistrer »),
// and the Calques kept crisp while the rest of the map is dimmed (`null` = no
// Calque session, nothing dimmed).
export function useMapLayerTree(operationId: string) {
	const trpc = useTRPC()
	const ws = useOptionalOperationWorkspace()?.layerWorkspace
	const { data: savedTree } = useQuery(trpc.layer.tree.queryOptions({ operationId }))
	const links = useLayerLinks(operationId)
	const stylePreview = ws?.stylePreview ?? null
	const drawing = !!ws?.drawTool
	const drawLayerId = ws?.drawLayerId ?? null
	const selectedId = ws?.selectedLayerItemId ?? null
	const editingShapeId = ws?.editingShapeId ?? null

	const tree = useMemo(
		() => (savedTree ? applyStylePreview(savedTree, stylePreview) : undefined),
		[savedTree, stylePreview],
	)
	const focusIds = useMemo(
		() =>
			tree
				? calqueFocusLayerIds(
						tree,
						{ stylePreview, drawing, drawLayerId, selectedId, editingShapeId },
						links,
					)
				: null,
		[tree, stylePreview, drawing, drawLayerId, selectedId, editingShapeId, links],
	)
	return { tree, focusIds }
}
