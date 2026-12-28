import type { ZoneKind, ZoneStrokeStyle } from '@faufil/domain'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'

import { StrokeStyleSelect, type ZoneTypeRow, type ZoneTypeTemplateRow } from './shared'
import { type NamedRows, TypeNameField } from './type-name-field'
import { ZoneFillColorField, ZoneRouteEffectChoice } from './zone-type-form-parts'

export type ZoneTypeFieldName =
	| 'name'
	| 'strokeColor'
	| 'strokeStyle'
	| 'strokeWidth'
	| 'defaultKind'

export const ZONE_TYPE_FORM_DEFAULTS = {
	strokeColor: '#ef4444',
	strokeStyle: 'solid' as ZoneStrokeStyle,
	strokeWidth: 2,
	fillColor: null,
	defaultKind: 'information' as ZoneKind,
}

/** Edit-form values of a Zone Type, Template or Operation copy alike. */
export function zoneTypeFormValues(row: ZoneTypeTemplateRow | ZoneTypeRow) {
	return {
		id: row.id,
		name: row.name,
		strokeColor: row.strokeColor,
		strokeStyle: row.strokeStyle,
		strokeWidth: row.strokeWidth,
		fillColor: row.fillColor,
		defaultKind: row.defaultKind,
	}
}

// The Zone Type form, shared by the Template flavor (zone-type-dialogs.tsx)
// and the Operation copy (zone-type-operation-dialogs.tsx). The dialogs stay
// separate: their schemas, mutations and invalidations differ. `register` is
// narrowed to the fields drawn here, so each dialog passes its own form's
// `register` without a generic type over both schemas.
export function ZoneTypeFormFields({
	idPrefix,
	register,
	nameError,
	rows,
	saved,
	fillColor,
	onFillColorChange,
}: {
	idPrefix: string
	register: (name: ZoneTypeFieldName) => UseFormRegisterReturn<string>
	nameError: string | undefined
	rows: NamedRows
	// The Type being edited, absent on creation: left out of the name check, and its
	// stored kind tells the route effect choice when to say drawn Zones keep theirs.
	saved?: { id: string; defaultKind: ZoneKind } | null
	fillColor: string | null | undefined
	onFillColorChange: (fillColor: string | null) => void
}) {
	const { t } = useTranslation()
	const id = (field: string) => `${idPrefix}-${field}`
	return (
		<>
			<TypeNameField
				id={id('name')}
				label={t('zoneTypes.name')}
				error={nameError}
				registration={register('name')}
				rows={rows}
				ownId={saved?.id}
			/>
			<ZoneRouteEffectChoice
				idPrefix={idPrefix}
				registration={register('defaultKind')}
				savedKind={saved?.defaultKind}
			/>
			<FormField id={id('stroke-color')} label={t('zoneTypes.strokeColor')}>
				<Input id={id('stroke-color')} type="color" {...register('strokeColor')} />
			</FormField>
			<FormField id={id('stroke-style')} label={t('zoneTypes.strokeStyle')}>
				<StrokeStyleSelect id={id('stroke-style')} {...register('strokeStyle')} />
			</FormField>
			<FormField id={id('stroke-width')} label={t('zoneTypes.strokeWidth')}>
				<Input id={id('stroke-width')} type="number" min={1} {...register('strokeWidth')} />
			</FormField>
			<ZoneFillColorField idPrefix={idPrefix} fillColor={fillColor} onChange={onFillColorChange} />
		</>
	)
}
