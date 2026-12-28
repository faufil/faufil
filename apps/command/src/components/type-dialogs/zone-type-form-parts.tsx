import type { ZoneKind } from '@faufil/domain'
import { useState } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'

// Pieces of the Zone Type form (zone-type-form-fields.tsx).

// The checkbox that toggles a Zone Type's optional fill color on/off.
export function ZoneFillColorField({
	fillColor,
	onChange,
	idPrefix,
}: {
	fillColor: string | null | undefined
	onChange: (fillColor: string | null) => void
	idPrefix: string
}) {
	const { t } = useTranslation()
	return (
		<FormField id={`${idPrefix}-fill-enabled`} label={t('zoneTypes.fillColor')}>
			<div className="flex items-center gap-2">
				<label className="flex size-6 items-center justify-center">
					<input
						id={`${idPrefix}-fill-enabled`}
						type="checkbox"
						checked={fillColor != null}
						onChange={(e) => onChange(e.target.checked ? '#ffffff' : null)}
					/>
				</label>
				{fillColor != null && (
					<Input
						id={`${idPrefix}-fill-color`}
						type="color"
						value={fillColor}
						onChange={(e) => onChange(e.target.value)}
					/>
				)}
			</div>
		</FormField>
	)
}

// What the Type does to routes: "Contourner" (`interdite`) or
// "Aucun effet" (`information`), stored values unchanged. Each Zone takes its kind from
// the Type when drawn and keeps it, so once an edit changes the choice (`savedKind`,
// absent on creation) the form says the drawn Zones keep theirs.
const ROUTE_EFFECT_CHOICES = ['interdite', 'information'] as const

export function ZoneRouteEffectChoice({
	idPrefix,
	registration,
	savedKind,
}: {
	idPrefix: string
	registration: UseFormRegisterReturn<string>
	savedKind: ZoneKind | undefined
}) {
	const { t } = useTranslation()
	const [changed, setChanged] = useState(false)
	return (
		<fieldset className="flex flex-col gap-1.5">
			<legend className="mb-1.5 text-sm leading-none font-medium">
				{t('zoneTypes.routeEffect.label')}
			</legend>
			<div className="grid gap-3 sm:grid-cols-2">
				{ROUTE_EFFECT_CHOICES.map((value) => (
					<label
						key={value}
						htmlFor={`${idPrefix}-route-effect-${value}`}
						className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-primary has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
					>
						<input
							id={`${idPrefix}-route-effect-${value}`}
							type="radio"
							value={value}
							className="mt-0.5 size-4 accent-primary"
							{...registration}
							onChange={(event) => {
								setChanged(savedKind !== undefined && event.target.value !== savedKind)
								return registration.onChange(event)
							}}
						/>
						<span className="flex flex-col gap-0.5">
							<span className="text-sm font-medium">{t(`zoneTypes.routeEffect.${value}`)}</span>
							<span className="text-sm text-muted-foreground">
								{t(`zoneTypes.routeEffect.${value}Hint`)}
							</span>
						</span>
					</label>
				))}
			</div>
			{changed && (
				<p className="text-sm text-muted-foreground">{t('zoneTypes.routeEffect.drawnZonesKeep')}</p>
			)}
		</fieldset>
	)
}
