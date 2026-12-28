import { createAssetInputSchema, updateAssetInputSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import { AssetFormFields } from './asset-form-fields'
import type { AssetRow } from './rows'

export function CreateAssetDialog({
	operationId,
	organizationId,
	teams,
	statuses,
	assetTypes,
	disabled,
	triggerLabel,
	// Seeds the Team field from the « Ajouter un moyen » under a Team box;
	// undefined elsewhere (« Aucune équipe »). The field stays editable.
	defaultTeamId,
	triggerClassName,
}: {
	operationId: string
	organizationId: string
	teams: { id: string; name: string }[]
	statuses: { id: string; label: string | null }[]
	assetTypes: { id: string; name: string }[]
	disabled: boolean
	triggerLabel?: string
	defaultTeamId?: string
	triggerClassName?: string
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.asset.list.queryKey({ operationId }))

	const createAsset = useMutation(trpc.asset.create.mutationOptions({ onSuccess: invalidate }))

	const { open, setOpen, register, errors, isSubmitting, onSubmit } = useCreateEntityDialog({
		schema: createAssetInputSchema,
		defaultValues: {
			operationId,
			organizationId,
			statusId: statuses[0]?.id,
			assetTypeId: assetTypes[0]?.id,
			teamId: defaultTeamId,
		},
		mutation: createAsset,
	})

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={setOpen}
			label={t('assets.create')}
			triggerLabel={triggerLabel}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
			triggerSize="sm"
			triggerClassName={triggerClassName}
			triggerDisabled={disabled || statuses.length === 0 || assetTypes.length === 0}
		>
			<input type="hidden" {...register('operationId')} />
			<input type="hidden" {...register('organizationId')} />
			<AssetFormFields
				idPrefix="asset"
				register={register}
				errors={{ name: errors.name?.message, assetTypeId: errors.assetTypeId?.message }}
				teams={teams}
				statuses={statuses}
				assetTypes={assetTypes}
			/>
		</CreateEntityDialog>
	)
}

export function EditAssetDialog({
	asset,
	operationId,
	teams,
	statuses,
	assetTypes,
	onOpenChange,
}: {
	asset: AssetRow | null
	operationId: string
	teams: { id: string; name: string }[]
	statuses: { id: string; label: string | null }[]
	assetTypes: { id: string; name: string }[]
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.asset.list.queryKey({ operationId }))

	const updateAsset = useMutation(trpc.asset.update.mutationOptions({ onSuccess: invalidate }))

	const { register, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateAssetInputSchema,
		values: asset
			? {
					id: asset.id,
					name: asset.name,
					assetTypeId: asset.assetTypeId,
					teamId: asset.teamId,
					statusId: asset.statusId,
				}
			: undefined,
		onClose: () => onOpenChange(false),
		mutation: updateAsset,
	})

	return (
		<EntityFormDialog
			open={!!asset}
			onOpenChange={onOpenChange}
			title={t('assets.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<AssetFormFields
				idPrefix="edit-asset"
				register={register}
				errors={{ name: errors.name?.message, assetTypeId: errors.assetTypeId?.message }}
				teams={teams}
				statuses={statuses}
				assetTypes={assetTypes}
			/>
		</EntityFormDialog>
	)
}

export function DeleteAssetDialog({
	asset,
	operationId,
	onOpenChange,
}: {
	asset: AssetRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.asset.list.queryKey({ operationId }))

	const deleteAsset = useMutation(
		trpc.asset.delete.mutationOptions({
			onSuccess: () => {
				invalidate()
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!asset}
			onOpenChange={onOpenChange}
			name={asset?.name ?? ''}
			isPending={deleteAsset.isPending}
			error={deleteAsset.error}
			onConfirm={() => asset && deleteAsset.mutate({ id: asset.id })}
		/>
	)
}

// Bulk counterpart of DeleteAssetDialog, for the grouped context menu — the
// confirmation names a count rather than a single Moyen. `onDeleted` lets the caller
// clear the selection once every delete has actually gone through, not on open.
export function DeleteAssetsDialog({
	assetIds,
	operationId,
	onOpenChange,
	onDeleted,
}: {
	assetIds: string[]
	operationId: string
	onOpenChange: (open: boolean) => void
	onDeleted?: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.asset.list.queryKey({ operationId }))
	const open = assetIds.length > 0

	const deleteAsset = useMutation(trpc.asset.delete.mutationOptions())
	const [isDeleting, setIsDeleting] = useState(false)
	const [error, setError] = useState<unknown>(null)

	async function handleConfirm() {
		setIsDeleting(true)
		setError(null)
		try {
			await Promise.all(assetIds.map((id) => deleteAsset.mutateAsync({ id })))
			invalidate()
			onOpenChange(false)
			onDeleted?.()
		} catch (caught) {
			setError(caught)
		} finally {
			setIsDeleting(false)
		}
	}

	return (
		<ConfirmDeleteDialog
			open={open}
			onOpenChange={onOpenChange}
			name={t('assets.countLabel', { count: assetIds.length })}
			isPending={isDeleting}
			error={error}
			onConfirm={handleConfirm}
		/>
	)
}
