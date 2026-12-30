import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { useTRPC } from '@/lib/trpc'

// Shared by the header and the « en préparation » banner: reads the Operation again, then says so.
export function useOperationStatusUpdate(operationId: string) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	return useMutation(
		trpc.operation.update.mutationOptions({
			onSuccess: (_, variables) => {
				queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operationId }),
				})
				if (variables.status) toast(t(`operations.statusChangedToast.${variables.status}`))
			},
		}),
	)
}
