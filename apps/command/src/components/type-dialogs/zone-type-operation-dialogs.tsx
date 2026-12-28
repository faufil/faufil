// CRUD dialogs for Zone Type (Operation-scoped copy,
// operation-workspace/parametres-panel.tsx). See zone-type-dialogs.tsx for the
// Template flavor (Organization-scoped) and why only the form is shared.

import { createZoneTypeInputSchema, updateZoneTypeInputSchema } from '@faufil/domain'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import { ConfirmDeleteTypeDialog, invalidateAndClose } from './confirm-delete-type-dialog'
import type { ZoneTypeRow } from './shared'
import {
	ZONE_TYPE_FORM_DEFAULTS,
	ZoneTypeFormFields,
	zoneTypeFormValues,
} from './zone-type-form-fields'

export function CreateZoneTypeDialog({
	operationId,
	disabled,
	open: controlledOpen,
	onOpenChange: controlledOnOpenChange,
	onCreated,
}: {
	operationId: string
	disabled: boolean
	// See CreatePoiTypeDialog's own comment above; the same
	// "Nouveau type…" entry exists in the POI panel's zone-type-to-draw menu.
	open?: boolean
	onOpenChange?: (open: boolean) => void
	onCreated?: (zoneType: ZoneTypeRow) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.zoneType.list.queryKey({ operationId }))
	const { data: rows } = useQuery(trpc.zoneType.list.queryOptions({ operationId }))

	const createType = useMutation(
		trpc.zoneType.create.mutationOptions({
			onSuccess: (created) => {
				invalidate()
				onCreated?.(created)
			},
		}),
	)

	const { open, setOpen, register, watch, setValue, errors, isSubmitting, onSubmit } =
		useCreateEntityDialog({
			schema: createZoneTypeInputSchema,
			defaultValues: { operationId, ...ZONE_TYPE_FORM_DEFAULTS },
			mutation: createType,
			open: controlledOpen,
			onOpenChange: controlledOnOpenChange,
		})

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={setOpen}
			label={t('zoneTypes.create')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
			triggerSize="sm"
			triggerDisabled={disabled}
			showTrigger={controlledOpen === undefined}
		>
			<input type="hidden" {...register('operationId')} />
			<ZoneTypeFormFields
				idPrefix="op-zt"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				fillColor={watch('fillColor')}
				onFillColorChange={(fillColor) => setValue('fillColor', fillColor)}
			/>
		</CreateEntityDialog>
	)
}

export function EditZoneTypeDialog({
	zoneType,
	operationId,
	onOpenChange,
}: {
	zoneType: ZoneTypeRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.zoneType.list.queryKey({ operationId }))
	const { data: rows } = useQuery(trpc.zoneType.list.queryOptions({ operationId }))

	const updateType = useMutation(trpc.zoneType.update.mutationOptions({ onSuccess: invalidate }))

	const { register, watch, setValue, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateZoneTypeInputSchema,
		values: zoneType ? zoneTypeFormValues(zoneType) : undefined,
		onClose: () => onOpenChange(false),
		mutation: updateType,
	})

	return (
		<EntityFormDialog
			open={!!zoneType}
			onOpenChange={onOpenChange}
			title={t('zoneTypes.editTitleNamed', { name: zoneType?.name })}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<ZoneTypeFormFields
				idPrefix="edit-op-zt"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				saved={zoneType}
				fillColor={watch('fillColor')}
				onFillColorChange={(fillColor) => setValue('fillColor', fillColor)}
			/>
		</EntityFormDialog>
	)
}

export function DeleteZoneTypeDialog({
	zoneType,
	operationId,
	onOpenChange,
}: {
	zoneType: ZoneTypeRow | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.zoneType.list.queryKey({ operationId }))

	const deleteType = useMutation(
		trpc.zoneType.delete.mutationOptions({
			onSuccess: invalidateAndClose(invalidate, onOpenChange),
		}),
	)

	return (
		<ConfirmDeleteTypeDialog row={zoneType} onOpenChange={onOpenChange} mutation={deleteType} />
	)
}
