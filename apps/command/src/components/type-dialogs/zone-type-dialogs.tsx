// CRUD dialogs for Zone Type Template (Organization-scoped,
// apps/command/src/pages/organization-detail-page.tsx). See
// zone-type-operation-dialogs.tsx for the Operation-scoped copy. Only the form
// is shared (ZoneTypeFormFields, ./shared): schemas, mutations and invalidations
// differ, and one dialog generic over both would need a generic register() type.

import {
	createZoneTypeTemplateInputSchema,
	updateZoneTypeTemplateInputSchema,
} from '@faufil/domain'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import { ConfirmDeleteTypeDialog, invalidateAndClose } from './confirm-delete-type-dialog'
import type { ZoneTypeTemplateRow } from './shared'
import {
	ZONE_TYPE_FORM_DEFAULTS,
	ZoneTypeFormFields,
	zoneTypeFormValues,
} from './zone-type-form-fields'

export function CreateZoneTypeTemplateDialog({
	organizationId,
	disabled,
}: {
	organizationId: string
	disabled: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.zoneTypeTemplate.list.queryKey({ organizationId }))
	const { data: rows } = useQuery(trpc.zoneTypeTemplate.list.queryOptions({ organizationId }))

	const createTemplate = useMutation(
		trpc.zoneTypeTemplate.create.mutationOptions({ onSuccess: invalidate }),
	)

	const { open, setOpen, register, watch, setValue, errors, isSubmitting, onSubmit } =
		useCreateEntityDialog({
			schema: createZoneTypeTemplateInputSchema,
			defaultValues: { organizationId, ...ZONE_TYPE_FORM_DEFAULTS },
			mutation: createTemplate,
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
		>
			<input type="hidden" {...register('organizationId')} />
			<ZoneTypeFormFields
				idPrefix="zt"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				fillColor={watch('fillColor')}
				onFillColorChange={(fillColor) => setValue('fillColor', fillColor)}
			/>
		</CreateEntityDialog>
	)
}

export function EditZoneTypeTemplateDialog({
	zoneTypeTemplate,
	organizationId,
	onOpenChange,
}: {
	zoneTypeTemplate: ZoneTypeTemplateRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.zoneTypeTemplate.list.queryKey({ organizationId }))
	const { data: rows } = useQuery(trpc.zoneTypeTemplate.list.queryOptions({ organizationId }))

	const updateTemplate = useMutation(
		trpc.zoneTypeTemplate.update.mutationOptions({ onSuccess: invalidate }),
	)

	const { register, watch, setValue, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateZoneTypeTemplateInputSchema,
		values: zoneTypeTemplate ? zoneTypeFormValues(zoneTypeTemplate) : undefined,
		onClose: () => onOpenChange(false),
		mutation: updateTemplate,
	})

	return (
		<EntityFormDialog
			open={!!zoneTypeTemplate}
			onOpenChange={onOpenChange}
			title={t('zoneTypes.editTitleNamed', { name: zoneTypeTemplate?.name })}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<ZoneTypeFormFields
				idPrefix="edit-zt"
				register={register}
				nameError={errors.name?.message}
				rows={rows}
				saved={zoneTypeTemplate}
				fillColor={watch('fillColor')}
				onFillColorChange={(fillColor) => setValue('fillColor', fillColor)}
			/>
		</EntityFormDialog>
	)
}

export function DeleteZoneTypeTemplateDialog({
	zoneTypeTemplate,
	organizationId,
	onOpenChange,
}: {
	zoneTypeTemplate: ZoneTypeTemplateRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.zoneTypeTemplate.list.queryKey({ organizationId }))

	const deleteTemplate = useMutation(
		trpc.zoneTypeTemplate.delete.mutationOptions({
			onSuccess: invalidateAndClose(invalidate, onOpenChange),
		}),
	)

	return (
		<ConfirmDeleteTypeDialog
			row={zoneTypeTemplate}
			onOpenChange={onOpenChange}
			mutation={deleteTemplate}
		/>
	)
}
