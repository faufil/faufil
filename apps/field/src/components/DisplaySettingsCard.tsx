import { useTranslation } from 'react-i18next'

import { InfoRow } from './InfoRow'
import { ThemePicker } from './ThemePicker'
import { TitledCard } from './TitledCard'

// « Affichage » in « Plus ». The basemap stays on the map's own sheet.
export function DisplaySettingsCard() {
	const { t } = useTranslation()
	return (
		<TitledCard title={t('field.profile.displaySectionTitle')}>
			<InfoRow label={t('field.theme.label')}>
				<ThemePicker />
			</InfoRow>
		</TitledCard>
	)
}
