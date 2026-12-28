// The « Adresse de la légende » field of both Calque de référence tiers.
// The schema's sentinel INVALID_MAP_LAYER_LEGEND_URL (packages/domain) is never
// shown raw: it resolves to the translated message.

import { INVALID_MAP_LAYER_LEGEND_URL } from '@faufil/domain'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'

export function LegendUrlField({
	id,
	registration,
	message,
}: {
	id: string
	registration: UseFormRegisterReturn
	message: string | undefined
}) {
	const { t } = useTranslation()
	const error = message === INVALID_MAP_LAYER_LEGEND_URL ? t('mapLayers.legendUrlInvalid') : message
	return (
		<FormField id={id} label={t('mapLayers.legendUrl')} error={error}>
			<Input
				id={id}
				type="url"
				className="font-mono text-xs"
				{...registration}
				aria-invalid={!!error}
			/>
		</FormField>
	)
}
