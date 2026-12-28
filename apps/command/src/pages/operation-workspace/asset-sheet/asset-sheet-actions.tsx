import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { AlertDispatchSelect } from '../alert-dispatch-select'
import type { AssetRowItemProps } from '../asset-row-item'
import { AssignPicker, type AssignPickerHandler } from '../assign-picker'
import type { AssetRow } from '../dialogs'
import type { AssetSheetNowActions } from './asset-sheet-types'

// The gestures of a Moyen's sheet, each null when the viewer cannot make it.
export function useSheetActions(
	operationId: string,
	rowProps: AssetRowItemProps,
	assets: AssetRow[],
	tour: RouterOutputs['tour']['list'][number] | undefined,
	canManage: boolean,
): AssetSheetNowActions {
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const assetId = rowProps.asset.row.id
	const { handlers, presentation } = rowProps
	const { data: alerts } = useQuery({
		...trpc.alert.listForOperation.queryOptions({ operationId }),
		enabled: canManage,
	})
	const invalidate = (queryKey: readonly unknown[]) => queryClient.invalidateQueries({ queryKey })
	const acknowledge = useMutation(
		trpc.alert.acknowledge.mutationOptions({
			onSuccess: () => invalidate(trpc.alert.listForOperation.queryKey({ operationId })),
		}),
	)
	const advance = useMutation(
		trpc.tour.advance.mutationOptions({
			onSuccess: () => {
				invalidate(trpc.tour.list.queryKey({ operationId }))
				invalidate(trpc.poiAssignment.listActive.queryKey({ operationId }))
			},
		}),
	)
	const openAlert = rowProps.asset.alarm
		? alerts?.find((alert) => alert.assetId === assetId && alert.state !== 'closed')
		: undefined
	// An Éditeur on another Organisation's Moyen keeps the Operation-wide gestures only.
	const assign = presentation.editRefused ? null : handlers.assignPerson
	const readOnly = presentation.isReadOnlyViewer || presentation.editRefused
	const canAdvance =
		canManage && !!tour && tour.stops.length > 0 && (!tour.head || !!tour.head.arrivedAt)

	return {
		onAcknowledgeAlert:
			openAlert?.state === 'open' ? () => acknowledge.mutate({ id: openAlert.id }) : null,
		dispatchToAlarm: openAlert ? (
			<AlertDispatchSelect
				operationId={operationId}
				targetAssetId={assetId}
				assets={assets}
				onDispatched={() => undefined}
				className="h-8 bg-background"
			/>
		) : null,
		onEndSoloOuting: handlers.onEndSoloOuting ?? null,
		onSendToNextPoint: canAdvance ? () => advance.mutate({ assetId }) : null,
		routingLink:
			tour && !presentation.isReadOnlyViewer
				? { operationId, tab: 'routing', searchPatch: { asset: undefined, tab: undefined } }
				: null,
		onPlaceOnMap: readOnly ? null : handlers.onPlaceOnMap,
		assignPerson: assign
			? (trigger) => <AssignPersonSlot handler={assign} trigger={trigger} />
			: null,
		onReply: handlers.onMessage,
		onOpenPerson: handlers.onOpenPerson ?? null,
	}
}

function AssignPersonSlot({
	handler,
	trigger,
}: { handler: AssignPickerHandler; trigger: ReactNode }) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	return (
		<AssignPicker
			open={open}
			onOpenChange={setOpen}
			handler={handler}
			label={t('workspace.equipes.assignPerson')}
			emptyLabel={t('workspace.equipes.assignEmpty')}
		>
			{trigger}
		</AssignPicker>
	)
}
