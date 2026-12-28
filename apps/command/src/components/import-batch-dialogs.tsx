// Lot d'import dialogs: rename (design 3j, "nom partagé,
// rien d'autre ne change") and delete (design 3h, the ticket's own "l'écran le
// plus important"). Both are shared between the Paramètres › Imports table and
// the map's Calques popover (github.md precedent: one dialog set, several
// entry points, same shape as map-layer-dialogs.tsx).

import { renameImportBatchInputSchema } from '@faufil/domain'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { EntityFormDialog } from '@/components/entity-form-dialog'
import { FormField } from '@/components/form-field'
import { MutationErrorText } from '@/components/mutation-error-text'
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { guardOpenChangeWhilePending } from '@/lib/dialog-pending-guard'
import type { RouterOutputs } from '@/lib/trpc'
import { useTRPC } from '@/lib/trpc'

export type ImportBatchRow = RouterOutputs['importBatch']['list'][number]

export function RenameImportBatchDialog({
	batch,
	operationId,
	onOpenChange,
}: {
	batch: ImportBatchRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.importBatch.list.queryKey({ operationId }))

	const renameBatch = useMutation(
		trpc.importBatch.rename.mutationOptions({ onSuccess: invalidate }),
	)

	const { register, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: renameImportBatchInputSchema,
		values: batch ? { id: batch.id, name: batch.name } : undefined,
		onClose: () => onOpenChange(false),
		mutation: renameBatch,
	})

	return (
		<EntityFormDialog
			open={!!batch}
			onOpenChange={onOpenChange}
			title={t('workspace.imports.renameTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<p className="text-sm text-muted-foreground">{t('workspace.imports.renameDescription')}</p>
			<FormField id="ib-name" label={t('workspace.imports.lotName')} error={errors.name?.message}>
				<Input id="ib-name" {...register('name')} />
			</FormField>
		</EntityFormDialog>
	)
}

// Design 3h — the proportion bar + the two decompte tiles, fed by
// `previewDelete` (never a client-side guess) before the operator ever sees a
// confirm button they could commit blind.
export function DeleteImportBatchDialog({
	batch,
	operationId,
	onOpenChange,
	onArchiveInstead,
}: {
	batch: ImportBatchRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
	onArchiveInstead: (batch: ImportBatchRow) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.importBatch.list.queryKey({ operationId }))

	const { data: preview } = useQuery({
		...trpc.importBatch.previewDelete.queryOptions({ id: batch?.id ?? '' }),
		enabled: !!batch,
	})
	const deleteBatch = useMutation(
		trpc.importBatch.delete.mutationOptions({
			onSuccess: () => {
				invalidate()
				onOpenChange(false)
			},
		}),
	)

	const totalObjects = batch ? batch.poiCount + batch.zoneCount : 0
	const deletedCount = preview ? preview.deletedPoiCount + preview.deletedZoneCount : null
	const archivedCount = preview ? preview.archivedPoiCount + preview.archivedZoneCount : null
	const archivedShare =
		deletedCount !== null && archivedCount !== null && totalObjects > 0
			? (archivedCount / totalObjects) * 100
			: 0

	return (
		<AlertDialog
			open={!!batch}
			onOpenChange={guardOpenChangeWhilePending(deleteBatch.isPending, onOpenChange)}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{t('workspace.imports.deleteTitle', { name: batch?.name ?? '' })}
					</AlertDialogTitle>
					<AlertDialogDescription>
						{deletedCount !== null && archivedCount !== null && archivedCount > 0
							? t('workspace.imports.deleteDescriptionMixed', { count: totalObjects })
							: t('workspace.imports.deleteDescriptionClean', { count: totalObjects })}
					</AlertDialogDescription>
				</AlertDialogHeader>

				{deletedCount !== null && archivedCount !== null && (
					<div className="flex flex-col gap-3">
						{archivedCount > 0 && (
							<div
								className="flex h-2 w-full overflow-hidden rounded-full bg-muted"
								role="img"
								aria-label={t('workspace.imports.deleteProportionLabel', {
									deleted: deletedCount,
									archived: archivedCount,
								})}
							>
								<div
									className="h-full bg-destructive"
									style={{ width: `${100 - archivedShare}%` }}
								/>
								<div
									className="h-full bg-muted-foreground/40"
									style={{ width: `${archivedShare}%` }}
								/>
							</div>
						)}
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<div className="rounded-lg border p-3">
								<div className="text-2xl font-semibold">{deletedCount}</div>
								<p className="text-xs text-muted-foreground">
									{t('workspace.imports.deleteWillDelete')}
								</p>
							</div>
							{archivedCount > 0 && (
								<div className="rounded-lg border p-3">
									<div className="text-2xl font-semibold">{archivedCount}</div>
									<p className="text-xs text-muted-foreground">
										{t('workspace.imports.deleteWillArchive')}
									</p>
								</div>
							)}
						</div>
					</div>
				)}

				<p className="text-xs text-muted-foreground">
					{t('workspace.imports.deleteFootnote')}{' '}
					<button
						type="button"
						className="text-primary underline underline-offset-2"
						disabled={deleteBatch.isPending}
						onClick={() => {
							if (deleteBatch.isPending) return
							onOpenChange(false)
							if (batch) onArchiveInstead(batch)
						}}
					>
						{t('workspace.imports.deleteFootnoteArchiveLink')}
					</button>
				</p>

				<MutationErrorText error={deleteBatch.error} />

				<AlertDialogFooter>
					<AlertDialogCancel disabled={deleteBatch.isPending}>
						{t('common.cancel')}
					</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={deleteBatch.isPending || deletedCount === null || !batch}
						// Same dismiss-guard + error display as ConfirmDeleteDialog.
						onClick={(event) => {
							event.preventDefault()
							if (deleteBatch.isPending || !batch) return
							deleteBatch.mutate({ id: batch.id })
						}}
					>
						{deletedCount !== null
							? t('workspace.imports.deleteConfirm', { count: deletedCount })
							: t('common.delete')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
