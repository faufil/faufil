import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { useTRPC } from '@/lib/trpc'

// Every write the Calques tab makes, with one invalidation of the
// tree (the realtime event does the same on the other workstations) and one
// failure toast, so a row component only says what it wants done.
export function useLayerMutations(operationId: string) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const treeKey = trpc.layer.tree.queryKey({ operationId })
	const settle = {
		onSettled: () => queryClient.invalidateQueries({ queryKey: treeKey }),
		onError: () => toast.error(t('workspace.layersPanel.errors.generic')),
	}

	return {
		create: useMutation(trpc.layer.create.mutationOptions(settle)),
		update: useMutation(trpc.layer.update.mutationOptions(settle)),
		move: useMutation(trpc.layer.move.mutationOptions(settle)),
		remove: useMutation(trpc.layer.delete.mutationOptions(settle)),
		updateSource: useMutation(trpc.layer.updateSource.mutationOptions(settle)),
		updateFeature: useMutation(trpc.layer.updateFeature.mutationOptions(settle)),
		deleteFeature: useMutation(trpc.layer.deleteFeature.mutationOptions(settle)),
	}
}

export type LayerMutations = ReturnType<typeof useLayerMutations>
