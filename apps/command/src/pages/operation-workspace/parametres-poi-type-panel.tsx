import { type IconName, updatePoiTypeInputSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { Trash2, X } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { IconPicker } from '@/components/icon-picker'
import type { PoiTypeRow } from '@/components/type-dialogs'
import { poiTypeFormValues } from '@/components/type-dialogs/poi-type-form-fields'
import { TypeNameField } from '@/components/type-dialogs/type-name-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useEditEntityDialog } from '@/hooks/use-edit-entity-dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'

import { PoiMarkerBadge } from './poi-marker-badge'
import { useOperationWorkspace } from './workspace-context'

// op-10: a POI Type edited in a panel beside the list. Fermer and Échap
// ask to close (`onRequestClose`, which the list guards when something is typed);
// `onDirtyChange` tells the list whether there is.
const LAYERS =
	'[role="dialog"], [role="alertdialog"], [role="menu"], [data-radix-popper-content-wrapper]'

export function PoiTypeEditPanel({
	poiType,
	onSaved,
	onRequestClose,
	onDirtyChange,
	onDelete,
}: {
	poiType: PoiTypeRow
	onSaved: () => void
	onRequestClose: () => void
	onDirtyChange: (dirty: boolean) => void
	onDelete: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const ws = useOperationWorkspace()
	const invalidate = useInvalidateOnSuccess(
		trpc.poiType.list.queryKey({ operationId: ws.operationId }),
	)
	const update = useMutation(trpc.poiType.update.mutationOptions({ onSuccess: invalidate }))
	const { register, watch, setValue, errors, dirtyFields, isSubmitting, onSubmit } =
		useEditEntityDialog({
			schema: updatePoiTypeInputSchema,
			values: poiTypeFormValues(poiType),
			onClose: onSaved,
			mutation: update,
		})
	const dirty = Object.keys(dirtyFields).length > 0
	useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
	// Échap wherever the focus is, except inside a dialog, menu or popover, whose own Échap
	// closes only itself.
	useEffect(() => {
		function onKeyDown(event: KeyboardEvent) {
			if (event.key !== 'Escape' || event.defaultPrevented) return
			const target = event.target as Element | null
			if (target?.closest?.(LAYERS)) return
			onRequestClose()
		}
		document.addEventListener('keydown', onKeyDown)
		return () => document.removeEventListener('keydown', onKeyDown)
	}, [onRequestClose])
	const preview = {
		icon: watch('icon') ?? poiType.icon,
		color: watch('color') ?? poiType.color,
	}

	return (
		<form
			onSubmit={onSubmit}
			className="flex w-80 shrink-0 flex-col gap-4 rounded-lg border bg-card p-4"
		>
			<div className="flex items-center gap-3">
				<span className="scale-150 px-2">
					<PoiMarkerBadge poi={{ dangerous: false }} poiType={preview} />
				</span>
				<div className="min-w-0 flex-1">
					<p className="text-xs text-muted-foreground">{t('workspace.parametres.types.preview')}</p>
					<p className="truncate font-medium">{watch('name') ?? poiType.name}</p>
				</div>
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					aria-label={t('common.close')}
					onClick={onRequestClose}
				>
					<X />
				</Button>
			</div>
			<TypeNameField
				id="panel-pt-name"
				label={t('poiTypes.name')}
				error={errors.name?.message}
				registration={register('name')}
				rows={ws.poiTypes}
				ownId={poiType.id}
			/>
			<FormField id="panel-pt-icon" label={t('poiTypes.icon')}>
				<IconPicker
					value={watch('icon') as IconName}
					onChange={(icon) => setValue('icon', icon, { shouldDirty: true })}
				/>
			</FormField>
			<FormField id="panel-pt-color" label={t('poiTypes.color')}>
				<Input id="panel-pt-color" type="color" {...register('color')} />
			</FormField>
			<label htmlFor="panel-pt-dangerous" className="flex items-center justify-between text-sm">
				{t('poiTypes.dangerousDefault')}
				<Switch
					id="panel-pt-dangerous"
					checked={watch('dangerous') ?? false}
					onCheckedChange={(checked) => setValue('dangerous', checked, { shouldDirty: true })}
				/>
			</label>
			<div className="flex items-center justify-between">
				<Button type="button" variant="ghost" onClick={onDelete}>
					<Trash2 />
					{t('common.delete')}
				</Button>
				<Button type="submit" disabled={isSubmitting}>
					{t('common.save')}
				</Button>
			</div>
		</form>
	)
}
