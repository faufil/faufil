import { useTranslation } from 'react-i18next'

import { ReadOnlyValues } from '@/components/read-only-values'
import type { PerimeterDraft } from '@/lib/perimeter-draft'

export const PERIMETER_FIELDS = [
	['west', 'perimeterWest'],
	['south', 'perimeterSouth'],
	['east', 'perimeterEast'],
	['north', 'perimeterNorth'],
] as const

// The Périmètre's bounds for whoever may not change them: values, not fields.
export function PerimeterValues({ draft }: { draft: PerimeterDraft }) {
	const { t } = useTranslation()
	if (PERIMETER_FIELDS.every(([field]) => draft[field] === '')) return null
	return (
		<div className="border-b px-4 py-3">
			<ReadOnlyValues
				rows={PERIMETER_FIELDS.map(([field, labelKey]) => ({
					label: t(`workspace.parametres.${labelKey}`),
					value: draft[field],
				}))}
			/>
		</div>
	)
}

// « Contourner les POI dangereux », off when stored as 0 (avoidance-radius-card.tsx).
export function AvoidanceRadiusValue({ radiusMeters }: { radiusMeters: number }) {
	const { t, i18n } = useTranslation()
	const value =
		radiusMeters > 0
			? `${radiusMeters.toLocaleString(i18n.language)} ${t('workspace.parametres.meters')}`
			: t('workspace.parametres.readValue.off')
	const label = t('workspace.parametres.dangerousPoiAvoidance')
	return <ReadOnlyValues rows={[{ label, value }]} />
}
