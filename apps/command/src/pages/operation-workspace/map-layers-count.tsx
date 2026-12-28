import { useQuery } from '@tanstack/react-query'

import { isShownOnMap } from '@/lib/layer-tree/visibility'
import { useTRPC } from '@/lib/trpc'

import { useOptionalOperationWorkspace } from './workspace-context'

/** How many Calques and Sources this map shows, for the « Calques » badge. */
export function useShownLayerCount(operationId: string): number {
	const trpc = useTRPC()
	const workspace = useOptionalOperationWorkspace()
	const { data: tree } = useQuery(trpc.layer.tree.queryOptions({ operationId }))
	if (!workspace || !tree) return 0
	const overrides = workspace.layerWorkspace.visibilityOverrides
	return [...tree.layers, ...tree.sources].filter((item) => isShownOnMap(tree, overrides, item.id))
		.length
}

export function LayersCountBadge({ count }: { count: number }) {
	if (count <= 0) return null
	return (
		<span className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-medium text-primary-foreground">
			{count}
		</span>
	)
}
