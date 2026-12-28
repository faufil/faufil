import { useMutation } from '@tanstack/react-query'
import { MapPin, MessageSquare, ScrollText, Trash2, Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
	DeleteWithLossesDialog,
	type DeletionLoss,
	SOLID_DESTRUCTIVE,
} from '@/components/delete-with-losses-dialog'
import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

import type { OperationRow } from './dialogs'
import { OperationExportForm } from './operation-export-form'

// The red band of Paramètres › Général (docs/design-refs/2280-parametrage, 07).
// Operation Admin only, as `operation.delete` is.
export function OperationDeleteZone({
	canDelete,
	onDelete,
}: { canDelete: boolean; onDelete: () => void }) {
	const { t } = useTranslation()
	return (
		<div
			role="note"
			className="flex items-center justify-between gap-4 rounded-xl bg-destructive/10 px-5 py-3.5"
		>
			<span className="flex items-center gap-3 text-sm font-semibold text-destructive">
				<Trash2 aria-hidden="true" className="size-5" />
				{t('workspace.parametres.dangerZoneTitle')}
			</span>
			<Button
				className={SOLID_DESTRUCTIVE}
				disabled={!canDelete}
				title={canDelete ? undefined : t('common.insufficientRole')}
				onClick={onDelete}
			>
				{t('workspace.parametres.deleteOperation')}
			</Button>
		</div>
	)
}

export function operationDeletionLosses(
	t: (key: string, options?: Record<string, unknown>) => string,
	assetCount: number | undefined,
): DeletionLoss[] {
	const losses: DeletionLoss[] = []
	if (assetCount === undefined) {
		losses.push({ icon: Truck, label: t('workspace.parametres.deleteDialog.assetsUnknown') })
	} else if (assetCount > 0) {
		losses.push({
			icon: Truck,
			label: t('workspace.parametres.deleteDialog.assets', { count: assetCount }),
		})
	}
	losses.push(
		{ icon: MapPin, label: t('workspace.parametres.deleteDialog.places') },
		{ icon: MessageSquare, label: t('workspace.parametres.deleteDialog.messages') },
		{ icon: ScrollText, label: t('workspace.parametres.deleteDialog.journal') },
	)
	return losses
}

export function OperationDeleteDialog({
	open,
	onOpenChange,
	operation,
	assetCount,
	onDeleted,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	operation: Pick<OperationRow, 'id' | 'name'>
	assetCount: number | undefined
	onDeleted: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const deleteOperation = useMutation(
		trpc.operation.delete.mutationOptions({
			meta: { suppressErrorToast: true }, // shown in the dialog
			onSuccess: onDeleted,
		}),
	)

	return (
		<DeleteWithLossesDialog
			open={open}
			onOpenChange={onOpenChange}
			name={operation.name}
			losses={operationDeletionLosses(t, assetCount)}
			typeNameLabel={t('workspace.parametres.deleteDialog.typeName')}
			renderExport={(back) => (
				<OperationExportForm operationId={operation.id} onStarted={back} onBack={back} />
			)}
			isPending={deleteOperation.isPending}
			error={deleteOperation.error}
			onConfirm={() => deleteOperation.mutate({ id: operation.id })}
		/>
	)
}
