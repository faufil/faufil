// Operation tier (mapLayer): edit or delete a tile Source from the Calques tab.
// See ../map-layer-dialogs.tsx (barrel) for the split rationale.

import { updateMapLayerInputSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { ConfirmDeleteDialog } from '@/components/confirm-delete-dialog'
import { EntityFormDialog } from '@/components/entity-form-dialog'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useTRPC } from '@/lib/trpc'

import { type EditableSource, useInvalidateSources } from './operation-sources'
import { MapLayerFields, asMapLayerFieldValuesForm } from './shared'

export function EditMapLayerDialog({
	mapLayer,
	operationId,
	onOpenChange,
}: {
	mapLayer: EditableSource | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateSources(operationId)
	const updateLayer = useMutation(trpc.mapLayer.update.mutationOptions({ onSuccess: invalidate }))

	const { register, watch, setValue, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateMapLayerInputSchema,
		// Only the editable fields: a tree Source carries more, which the update refuses.
		values: mapLayer
			? {
					id: mapLayer.id,
					name: mapLayer.name,
					sourceLabel: mapLayer.sourceLabel,
					urlTemplate: mapLayer.urlTemplate,
					legendUrl: mapLayer.legendUrl ?? '',
					attribution: mapLayer.attribution,
					defaultOpacity: mapLayer.defaultOpacity,
				}
			: undefined,
		onClose: () => onOpenChange(false),
		mutation: updateLayer,
	})

	return (
		<EntityFormDialog
			open={!!mapLayer}
			onOpenChange={onOpenChange}
			title={t('mapLayers.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<MapLayerFields
				idPrefix="edit-ml"
				{...asMapLayerFieldValuesForm({ register, errors, watch, setValue })}
			/>
		</EntityFormDialog>
	)
}

export function DeleteMapLayerDialog({
	mapLayer,
	operationId,
	onOpenChange,
}: {
	mapLayer: Pick<EditableSource, 'id' | 'name'> | null
	operationId: string
	onOpenChange: (open: boolean) => void
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateSources(operationId)
	const deleteLayer = useMutation(
		trpc.mapLayer.delete.mutationOptions({
			onSuccess: () => {
				invalidate()
				onOpenChange(false)
			},
		}),
	)

	return (
		<ConfirmDeleteDialog
			open={!!mapLayer}
			onOpenChange={onOpenChange}
			name={mapLayer?.name ?? ''}
			isPending={deleteLayer.isPending}
			error={deleteLayer.error}
			onConfirm={() => mapLayer && deleteLayer.mutate({ id: mapLayer.id })}
		/>
	)
}
