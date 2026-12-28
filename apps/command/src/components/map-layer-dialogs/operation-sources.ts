import type { LayerSource } from '@faufil/domain'

import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

// What the Operation tier's dialogs read of a tile Source, whether it comes from
// `mapLayer.list` or from `layer.tree` (the Calques tab edits from the tree).
export type EditableSource = Pick<
	LayerSource,
	'id' | 'name' | 'sourceLabel' | 'urlTemplate' | 'legendUrl' | 'attribution' | 'defaultOpacity'
>

// Both reads of an Operation's Sources: the tree and the legacy list.
export function useInvalidateSources(operationId: string) {
	const trpc = useTRPC()
	const list = useInvalidateOnSuccess(trpc.mapLayer.list.queryKey({ operationId }))
	const tree = useInvalidateOnSuccess(trpc.layer.tree.queryKey({ operationId }))
	return () => {
		list()
		tree()
	}
}
