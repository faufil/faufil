// CRUD dialogs for POI Type — comes in a Template flavor (Organization-scoped,
// apps/command/src/pages/organization-detail-page.tsx) and a Type flavor
// (Operation-scoped copy, operation-workspace/parametres-panel.tsx). Only the form
// is shared (PoiTypeFormFields in poi-type-form-fields.tsx): schemas, mutations and invalidations
// differ, and one dialog generic over both would need a generic register() type.

import {
	type IconName,
	createPoiTypeInputSchema,
	createPoiTypeTemplateInputSchema,
	updatePoiTypeInputSchema,
	updatePoiTypeTemplateInputSchema,
} from '@faufil/domain'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { categoricalColorAt } from '@/lib/categorical-colors'
import { useTRPC } from '@/lib/trpc'

import { ConfirmDeleteTypeDialog, invalidateAndClose } from './confirm-delete-type-dialog'
import { PoiTypeFormFields, poiTypeFormValues } from './poi-type-form-fields'
import type { PoiTypeRow, PoiTypeTemplateRow } from './shared'

// ---- POI Type Template (Organization-scoped) ----

export function CreatePoiTypeTemplateDialog({
	organizationId,
	existingCount,
	disabled,
}: {
	organizationId: string
	existingCount: number
	disabled: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.poiTypeTemplate.list.queryKey({ organizationId }))

	const { data: rows } = useQuery(trpc.poiTypeTemplate.list.queryOptions({ organizationId }))
	const createTemplate = useMutation(
		trpc.poiTypeTemplate.create.mutationOptions({ onSuccess: invalidate }),
	)

	const { open, setOpen, register, watch, setValue, errors, isSubmitting, onSubmit } =
		useCreateEntityDialog({
			schema: createPoiTypeTemplateInputSchema,
			defaultValues: { organizationId, icon: 'MapPin', color: categoricalColorAt(0) },
			mutation: createTemplate,
		})

	// `useForm`'s own `defaultValues` is only read once at mount — reset()
	// afterwards would still race the list refetch this dialog's own
	// onSuccess triggers, so the fresh `existingCount` is applied here
	// instead, right as the dialog opens (always after that refetch has
	// long since resolved from the operator's own read-and-decide pause).
	function handleOpenChange(nextOpen: boolean) {
		if (nextOpen) setValue('color', categoricalColorAt(existingCount))
		setOpen(nextOpen)
	}

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={handleOpenChange}
			label={t('poiTypes.create')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
			triggerSize="sm"
			triggerDisabled={disabled}
		>
			<input type="hidden" {...register('organizationId')} />
			<PoiTypeFormFields
				idPrefix="pt"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				icon={watch('icon') as IconName}
				onIconChange={(icon) => setValue('icon', icon)}
			/>
		</CreateEntityDialog>
	)
}

export function EditPoiTypeTemplateDialog({
	poiTypeTemplate,
	organizationId,
	onOpenChange,
}: {
	poiTypeTemplate: PoiTypeTemplateRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.poiTypeTemplate.list.queryKey({ organizationId }))

	const { data: rows } = useQuery(trpc.poiTypeTemplate.list.queryOptions({ organizationId }))
	const updateTemplate = useMutation(
		trpc.poiTypeTemplate.update.mutationOptions({ onSuccess: invalidate }),
	)

	const { register, watch, setValue, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updatePoiTypeTemplateInputSchema,
		values: poiTypeTemplate ? poiTypeFormValues(poiTypeTemplate) : undefined,
		onClose: () => onOpenChange(false),
		mutation: updateTemplate,
	})

	return (
		<EntityFormDialog
			open={!!poiTypeTemplate}
			onOpenChange={onOpenChange}
			title={t('poiTypes.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<PoiTypeFormFields
				idPrefix="edit-pt"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				ownId={poiTypeTemplate?.id}
				icon={watch('icon') as IconName}
				onIconChange={(icon) => setValue('icon', icon)}
			/>
		</EntityFormDialog>
	)
}

export function DeletePoiTypeTemplateDialog({
	poiTypeTemplate,
	organizationId,
	onOpenChange,
}: {
	poiTypeTemplate: PoiTypeTemplateRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.poiTypeTemplate.list.queryKey({ organizationId }))

	const deleteTemplate = useMutation(
		trpc.poiTypeTemplate.delete.mutationOptions({
			onSuccess: invalidateAndClose(invalidate, onOpenChange),
		}),
	)

	return (
		<ConfirmDeleteTypeDialog
			row={poiTypeTemplate}
			onOpenChange={onOpenChange}
			mutation={deleteTemplate}
		/>
	)
}

// ---- POI Type (Operation-scoped copy) ----

export function CreatePoiTypeDialog({
	operationId,
	existingCount,
	disabled,
	open: controlledOpen,
	onOpenChange: controlledOnOpenChange,
	onCreated,
}: {
	operationId: string
	existingCount: number
	disabled: boolean
	// Lets the POI panel's own "Nouveau type de POI…" entry
	// (buried in a type-choosing menu, no button of its own) open this same dialog.
	// Both omitted: the default (own trigger button, own open state) —
	// see Paramètres → Modèles' call site below.
	open?: boolean
	onOpenChange?: (open: boolean) => void
	onCreated?: (poiType: PoiTypeRow) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.poiType.list.queryKey({ operationId }))

	const { data: rows } = useQuery(trpc.poiType.list.queryOptions({ operationId }))
	const createType = useMutation(
		trpc.poiType.create.mutationOptions({
			onSuccess: (created) => {
				invalidate()
				onCreated?.(created)
			},
		}),
	)

	const { open, setOpen, register, watch, setValue, errors, isSubmitting, onSubmit } =
		useCreateEntityDialog({
			schema: createPoiTypeInputSchema,
			defaultValues: { operationId, icon: 'MapPin' as IconName, color: categoricalColorAt(0) },
			mutation: createType,
			open: controlledOpen,
			onOpenChange: controlledOnOpenChange,
		})

	// See CreatePoiTypeTemplateDialog's own comment on why this is applied
	// on open rather than via `defaultValues`/`reset`.
	function handleOpenChange(nextOpen: boolean) {
		if (nextOpen) setValue('color', categoricalColorAt(existingCount))
		setOpen(nextOpen)
	}

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={handleOpenChange}
			label={t('poiTypes.create')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
			triggerSize="sm"
			triggerDisabled={disabled}
			showTrigger={controlledOpen === undefined}
		>
			<input type="hidden" {...register('operationId')} />
			<PoiTypeFormFields
				idPrefix="op-pt"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				icon={watch('icon') as IconName}
				onIconChange={(icon) => setValue('icon', icon)}
			/>
		</CreateEntityDialog>
	)
}

export function EditPoiTypeDialog({
	poiType,
	operationId,
	onOpenChange,
}: {
	poiType: PoiTypeRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.poiType.list.queryKey({ operationId }))

	const { data: rows } = useQuery(trpc.poiType.list.queryOptions({ operationId }))
	const updateType = useMutation(trpc.poiType.update.mutationOptions({ onSuccess: invalidate }))

	const { register, watch, setValue, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updatePoiTypeInputSchema,
		values: poiType ? poiTypeFormValues(poiType) : undefined,
		onClose: () => onOpenChange(false),
		mutation: updateType,
	})

	return (
		<EntityFormDialog
			open={!!poiType}
			onOpenChange={onOpenChange}
			title={t('poiTypes.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<PoiTypeFormFields
				idPrefix="edit-op-pt"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				ownId={poiType?.id}
				icon={watch('icon') as IconName}
				onIconChange={(icon) => setValue('icon', icon)}
			/>
		</EntityFormDialog>
	)
}

export function DeletePoiTypeDialog({
	poiType,
	operationId,
	onOpenChange,
}: {
	poiType: PoiTypeRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.poiType.list.queryKey({ operationId }))

	const deleteType = useMutation(
		trpc.poiType.delete.mutationOptions({
			onSuccess: invalidateAndClose(invalidate, onOpenChange),
		}),
	)

	return <ConfirmDeleteTypeDialog row={poiType} onOpenChange={onOpenChange} mutation={deleteType} />
}
