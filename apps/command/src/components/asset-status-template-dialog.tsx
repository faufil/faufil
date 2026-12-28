import { updateAssetStatusTemplateInputSchema } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { EntityFormDialog } from '@/components/entity-form-dialog'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

export type AssetStatusTemplateRow = RouterOutputs['assetStatusTemplate']['list'][number]

// Edit one of the 5 Organization status templates: relabel +
// recolour only (no create/delete — the axis is a fixed backbone). Clearing the
// label field ("Réinitialiser") resets it to null, i.e. the translatable default
// (`assets.statusDefaults.<code>`) rather than a verbatim override.
export function EditAssetStatusTemplateDialog({
	assetStatusTemplate,
	organizationId,
	onOpenChange,
}: {
	assetStatusTemplate: AssetStatusTemplateRow | null
	organizationId: string
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const updateTemplate = useMutation(
		trpc.assetStatusTemplate.update.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.assetStatusTemplate.list.queryKey({ organizationId }),
				}),
		}),
	)

	const { register, setValue, errors, isSubmitting, onSubmit } = useEditEntityDialog({
		schema: updateAssetStatusTemplateInputSchema,
		values: assetStatusTemplate
			? {
					id: assetStatusTemplate.id,
					// null (not customized) renders as an empty field showing the default;
					// submitting empty resets it back to null.
					label: assetStatusTemplate.label ?? '',
					color: assetStatusTemplate.color,
				}
			: undefined,
		onClose: () => onOpenChange(false),
		mutation: updateTemplate,
	})

	return (
		<EntityFormDialog
			open={!!assetStatusTemplate}
			onOpenChange={onOpenChange}
			title={t('assetStatuses.editTitle')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
		>
			<input type="hidden" {...register('id')} />
			<FormField id="edit-as-label" label={t('assetStatuses.label')} error={errors.label?.message}>
				<Input
					id="edit-as-label"
					placeholder={t('assetStatuses.labelPlaceholder')}
					{...register('label')}
				/>
			</FormField>
			<FormField id="edit-as-color" label={t('assetStatuses.color')}>
				<Input id="edit-as-color" type="color" {...register('color')} />
			</FormField>
			<Button
				type="button"
				variant="ghost"
				size="sm"
				className="self-start"
				onClick={() => setValue('label', '')}
			>
				{t('assetStatuses.reset')}
			</Button>
		</EntityFormDialog>
	)
}
