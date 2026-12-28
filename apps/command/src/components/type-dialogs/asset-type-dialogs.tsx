// CRUD dialogs for Asset Type — comes in a Template flavor (Organization-scoped,
// apps/command/src/pages/organization-detail-page.tsx) and a Type flavor
// (Operation-scoped copy, operation-workspace/parametres-panel.tsx). See
// type-dialogs.tsx's original header comment for why these aren't a single
// generic component parameterized over both.

import {
	type AssetTypeProfile,
	type IconName,
	createAssetTypeInputSchema,
	createAssetTypeTemplateInputSchema,
	updateAssetTypeInputSchema,
	updateAssetTypeTemplateInputSchema,
} from '@faufil/domain'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import { AssetTypeFormFields } from './asset-type-form-fields'
import type { AssetTypeRow, AssetTypeTemplateRow } from './shared'

// ---- Asset Type Template (Organization-scoped) ----

export function CreateAssetTypeTemplateDialog({
	organizationId,
	disabled,
}: {
	organizationId: string
	disabled: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(
		trpc.assetTypeTemplate.list.queryKey({ organizationId }),
	)

	const { data: rows } = useQuery(trpc.assetTypeTemplate.list.queryOptions({ organizationId }))
	const createTemplate = useMutation(
		trpc.assetTypeTemplate.create.mutationOptions({ onSuccess: invalidate }),
	)

	const { open, setOpen, register, watch, setValue, errors, isSubmitting, onSubmit } =
		useCreateEntityDialog({
			schema: createAssetTypeTemplateInputSchema,
			defaultValues: { organizationId, profile: 'vehicle', icon: 'Truck' },
			mutation: createTemplate,
		})

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={setOpen}
			label={t('assetTypes.create')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
			triggerSize="sm"
			triggerDisabled={disabled}
		>
			<input type="hidden" {...register('organizationId')} />
			<AssetTypeFormFields
				idPrefix="at"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				icon={watch('icon') as IconName}
				onIconChange={(icon) => setValue('icon', icon)}
			/>
		</CreateEntityDialog>
	)
}

export function EditAssetTypeTemplateDialog({
	assetTypeTemplate,
	organizationId,
	onOpenChange,
}: {
	assetTypeTemplate: AssetTypeTemplateRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(
		trpc.assetTypeTemplate.list.queryKey({ organizationId }),
	)

	const { data: rows } = useQuery(trpc.assetTypeTemplate.list.queryOptions({ organizationId }))
	const updateTemplate = useMutation(
		trpc.assetTypeTemplate.update.mutationOptions({ onSuccess: invalidate }),
	)

	const { register, watch, setValue, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateAssetTypeTemplateInputSchema,
		values: assetTypeTemplate
			? {
					id: assetTypeTemplate.id,
					name: assetTypeTemplate.name,
					profile: assetTypeTemplate.profile,
					icon: assetTypeTemplate.icon,
				}
			: undefined,
		onClose: () => onOpenChange(false),
		mutation: updateTemplate,
	})

	return (
		<EntityFormDialog
			open={!!assetTypeTemplate}
			onOpenChange={onOpenChange}
			title={t('assetTypes.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<AssetTypeFormFields
				idPrefix="edit-at"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				ownId={assetTypeTemplate?.id}
				icon={watch('icon') as IconName}
				onIconChange={(icon) => setValue('icon', icon)}
			/>
		</EntityFormDialog>
	)
}

export function DeleteAssetTypeTemplateDialog({
	assetTypeTemplate,
	organizationId,
	onOpenChange,
}: {
	assetTypeTemplate: AssetTypeTemplateRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(
		trpc.assetTypeTemplate.list.queryKey({ organizationId }),
	)

	const deleteTemplate = useMutation(
		trpc.assetTypeTemplate.delete.mutationOptions({
			onSuccess: () => {
				invalidate()
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!assetTypeTemplate}
			onOpenChange={onOpenChange}
			name={assetTypeTemplate?.name ?? ''}
			isPending={deleteTemplate.isPending}
			error={deleteTemplate.error}
			onConfirm={() => assetTypeTemplate && deleteTemplate.mutate({ id: assetTypeTemplate.id })}
		/>
	)
}

// ---- Asset Type (Operation-scoped copy) ----

export function CreateAssetTypeDialog({
	operationId,
	disabled,
}: {
	operationId: string
	disabled: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.assetType.list.queryKey({ operationId }))

	const { data: rows } = useQuery(trpc.assetType.list.queryOptions({ operationId }))
	const createType = useMutation(trpc.assetType.create.mutationOptions({ onSuccess: invalidate }))

	const { open, setOpen, register, watch, setValue, errors, isSubmitting, onSubmit } =
		useCreateEntityDialog({
			schema: createAssetTypeInputSchema,
			defaultValues: {
				operationId,
				profile: 'vehicle' as AssetTypeProfile,
				icon: 'Truck' as IconName,
			},
			mutation: createType,
		})

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={setOpen}
			label={t('assetTypes.create')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
			triggerSize="sm"
			triggerDisabled={disabled}
		>
			<input type="hidden" {...register('operationId')} />
			<AssetTypeFormFields
				idPrefix="op-at"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				icon={watch('icon') as IconName}
				onIconChange={(icon) => setValue('icon', icon)}
				profileHelp
			/>
		</CreateEntityDialog>
	)
}

export function EditAssetTypeDialog({
	assetType,
	operationId,
	onOpenChange,
}: {
	assetType: AssetTypeRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.assetType.list.queryKey({ operationId }))

	const { data: rows } = useQuery(trpc.assetType.list.queryOptions({ operationId }))
	const updateType = useMutation(trpc.assetType.update.mutationOptions({ onSuccess: invalidate }))

	const { register, watch, setValue, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateAssetTypeInputSchema,
		values: assetType
			? { id: assetType.id, name: assetType.name, profile: assetType.profile, icon: assetType.icon }
			: undefined,
		onClose: () => onOpenChange(false),
		mutation: updateType,
	})

	return (
		<EntityFormDialog
			open={!!assetType}
			onOpenChange={onOpenChange}
			title={t('assetTypes.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<AssetTypeFormFields
				idPrefix="edit-op-at"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				ownId={assetType?.id}
				icon={watch('icon') as IconName}
				onIconChange={(icon) => setValue('icon', icon)}
				profileHelp
			/>
		</EntityFormDialog>
	)
}

export function DeleteAssetTypeDialog({
	assetType,
	operationId,
	onOpenChange,
}: {
	assetType: AssetTypeRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.assetType.list.queryKey({ operationId }))

	const deleteType = useMutation(
		trpc.assetType.delete.mutationOptions({
			onSuccess: () => {
				invalidate()
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!assetType}
			onOpenChange={onOpenChange}
			name={assetType?.name ?? ''}
			isPending={deleteType.isPending}
			error={deleteType.error}
			onConfirm={() => assetType && deleteType.mutate({ id: assetType.id })}
		/>
	)
}
