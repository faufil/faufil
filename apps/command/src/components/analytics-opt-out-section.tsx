import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AccountRow } from '@/components/account-section'
import { HelpHint } from '@/components/ui/help-hint'
import { Switch } from '@/components/ui/switch'
import { type Analytics, analytics as defaultAnalytics } from '@/lib/analytics'

// Le refus de la mesure d'audience, gardé dans ce navigateur. Absent
// quand l'instance ne mesure rien (auto-hébergement). Une ligne de « Mes données ».
export function AnalyticsOptOutSection({
	analytics = defaultAnalytics,
}: { analytics?: Analytics }) {
	const { t } = useTranslation()
	const [counted, setCounted] = useState(() => !analytics.isOptedOut())

	if (!analytics.configured) return null

	return (
		<AccountRow
			label={
				<span className="flex items-center gap-1.5">
					{t('profile.analytics.label')}
					<HelpHint i18nKey="profile.analytics.help" />
				</span>
			}
			control={
				<Switch
					checked={counted}
					aria-label={t('profile.analytics.label')}
					onCheckedChange={(checked) => {
						analytics.setOptedOut(!checked)
						setCounted(checked)
					}}
				/>
			}
		/>
	)
}
