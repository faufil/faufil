// Organization tier (mapLayerTemplate) — Paramètres d'Organisation › Calques.
// See ../map-layer-dialogs.tsx (barrel) for the split rationale.

import { updateMapLayerTemplateInputSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import type { RouterOutputs } from '@/lib/trpc'
import { useTRPC } from '@/lib/trpc'

import { MapLayerFields, asMapLayerFieldValuesForm } from './shared'

export type MapLayerTemplateRow = RouterOutputs['mapLayerTemplate']['list'][number]

export function EditMapLayerTemplateDialog({
	mapLayerTemplate,
	organizationId,
	onOpenChange,
}: {
	mapLayerTemplate: MapLayerTemplateRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.mapLayerTemplate.list.queryKey({ organizationId }))

	const updateTemplate = useMutation(
		trpc.mapLayerTemplate.update.mutationOptions({ onSuccess: invalidate }),
	)

	const { register, watch, setValue, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateMapLayerTemplateInputSchema,
		values: mapLayerTemplate
			? {
					id: mapLayerTemplate.id,
					name: mapLayerTemplate.name,
					sourceLabel: mapLayerTemplate.sourceLabel,
					urlTemplate: mapLayerTemplate.urlTemplate,
					legendUrl: mapLayerTemplate.legendUrl ?? '',
					attribution: mapLayerTemplate.attribution,
					defaultOpacity: mapLayerTemplate.defaultOpacity,
				}
			: undefined,
		onClose: () => onOpenChange(false),
		mutation: updateTemplate,
	})

	return (
		<EntityFormDialog
			open={!!mapLayerTemplate}
			onOpenChange={onOpenChange}
			title={t('mapLayers.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<MapLayerFields
				idPrefix="edit-mlt"
				{...asMapLayerFieldValuesForm({ register, errors, watch, setValue })}
			/>
		</EntityFormDialog>
	)
}

export function DeleteMapLayerTemplateDialog({
	mapLayerTemplate,
	organizationId,
	onOpenChange,
}: {
	mapLayerTemplate: MapLayerTemplateRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.mapLayerTemplate.list.queryKey({ organizationId }))

	const deleteTemplate = useMutation(
		trpc.mapLayerTemplate.delete.mutationOptions({
			onSuccess: () => {
				invalidate()
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!mapLayerTemplate}
			onOpenChange={onOpenChange}
			name={mapLayerTemplate?.name ?? ''}
			isPending={deleteTemplate.isPending}
			error={deleteTemplate.error}
			onConfirm={() => mapLayerTemplate && deleteTemplate.mutate({ id: mapLayerTemplate.id })}
		/>
	)
}
