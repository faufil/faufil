import type { IconName } from '@faufil/domain'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { IconPicker } from '@/components/icon-picker'
import { Input } from '@/components/ui/input'

import type { PoiTypeRow, PoiTypeTemplateRow } from './shared'
import { type NamedRows, TypeNameField } from './type-name-field'

// The POI Type form, shared by the Template and Operation dialogs of poi-type-dialogs.tsx.
export function poiTypeFormValues(row: PoiTypeTemplateRow | PoiTypeRow) {
	return { id: row.id, name: row.name, icon: row.icon, color: row.color, dangerous: row.dangerous }
}

// `register` is narrowed to the fields drawn here, so every dialog passes its own
// form's `register` as is.
export function PoiTypeFormFields({
	idPrefix,
	register,
	nameError,
	rows,
	ownId,
	icon,
	onIconChange,
}: {
	idPrefix: string
	register: (name: 'name' | 'color' | 'dangerous') => UseFormRegisterReturn<string>
	nameError: string | undefined
	rows: NamedRows
	ownId?: string
	icon: IconName
	onIconChange: (icon: IconName) => void
}) {
	const { t } = useTranslation()
	const id = (field: string) => `${idPrefix}-${field}`
	return (
		<>
			<TypeNameField
				id={id('name')}
				label={t('poiTypes.name')}
				error={nameError}
				registration={register('name')}
				rows={rows}
				ownId={ownId}
			/>
			<FormField id={id('icon')} label={t('poiTypes.icon')}>
				<IconPicker value={icon} onChange={onIconChange} />
			</FormField>
			<FormField id={id('color')} label={t('poiTypes.color')}>
				<Input id={id('color')} type="color" {...register('color')} />
			</FormField>
			<label htmlFor={id('dangerous')} className="flex min-h-6 items-center gap-2 text-sm">
				<input id={id('dangerous')} type="checkbox" {...register('dangerous')} />
				{t('poiTypes.dangerousDefault')}
			</label>
		</>
	)
}
