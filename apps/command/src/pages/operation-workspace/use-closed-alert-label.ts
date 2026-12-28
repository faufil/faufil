import { useTranslation } from 'react-i18next'

import type { AlertRow } from './alert-presentation'
import { formatClock } from './use-alert-age'

// How a closed Alerte reads in the lists: when, and by whom or why.
export function useClosedAlertLabel(members: { userId: string; userName: string }[]) {
	const { t, i18n } = useTranslation()
	return (alert: AlertRow): string => {
		const time = alert.closedAt ? formatClock(alert.closedAt, i18n.language) : '—'
		const reason = alert.closeReason ?? 'lifted'
		if (reason !== 'lifted') {
			return t('workspace.alerts.closedAt', {
				time,
				reason: t(`workspace.alerts.closeReason.${reason}`),
			})
		}
		const name = members.find((m) => m.userId === alert.closedBy)?.userName
		return name
			? t('workspace.alerts.liftedAtBy', { time, name })
			: t('workspace.alerts.liftedAt', { time })
	}
}
