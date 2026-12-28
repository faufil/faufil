import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Select } from '@/components/ui/select'
import { useDispatchOptions } from '@/hooks/use-dispatch-choices'
import { getTrpcErrorCode, resolveErrorToastKey } from '@/lib/query-error-handling'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

interface AlertDispatchSelectProps {
	operationId: string
	// The Moyen in alert, which the others are sent toward.
	targetAssetId: string
	assets: { id: string; name: string; statusId?: string | null }[]
	onDispatched: () => void
	// The row behind it is tinted or solid: it chooses the fill and border.
	className?: string
}

// "Dépêcher un Moyen" on an active Alerte. Nearest first, with the status.
export function AlertDispatchSelect({
	operationId,
	targetAssetId,
	assets,
	onDispatched,
	className,
}: AlertDispatchSelectProps) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const assetName = (id: string) => assets.find((a) => a.id === id)?.name ?? '—'
	const names = (assetId: string) => ({
		dispatched: assetName(assetId),
		target: assetName(targetAssetId),
	})
	const dispatch = useMutation(
		trpc.poiAssignment.assign.mutationOptions({
			// The toast below replaces main.tsx's generic one.
			meta: { suppressErrorToast: true },
			onSuccess: (_data, variables) => {
				toast.success(t('workspace.alerts.dispatched', names(variables.assetId)))
				onDispatched()
				return queryClient.invalidateQueries({
					queryKey: trpc.poiAssignment.listActive.queryKey({ operationId }),
				})
			},
			onError: (error, variables) => {
				const key = resolveErrorToastKey(getTrpcErrorCode(error), '', error)
				const reason = key ? t(key) : error.message
				toast.error(t('workspace.alerts.dispatchFailed', { ...names(variables.assetId), reason }))
			},
		}),
	)
	const options = useDispatchOptions(operationId, targetAssetId, assets)
	if (options.length === 0) return null

	return (
		<Select
			value=""
			disabled={dispatch.isPending}
			aria-label={t('workspace.alerts.dispatch')}
			className={cn('h-8 w-44 bg-background text-foreground dark:bg-background', className)}
			onChange={(event) => {
				if (event.target.value) {
					dispatch.mutate({ assetId: event.target.value, targetAssetId })
				}
			}}
		>
			<option value="">{t('workspace.alerts.dispatch')}</option>
			{options.map((option) => (
				<option key={option.id} value={option.id}>
					{option.label}
				</option>
			))}
		</Select>
	)
}
