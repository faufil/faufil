import { formatDistanceMeters } from '@faufil/domain'
import { formatAgeSince } from '@faufil/i18n'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import type { ResponderAlert } from '../../hooks/useResponderAlerts'
import { distanceFromMe } from '../../lib/alert-order'
import { type AlertSeverity, alertSeverity, toDate } from '../../lib/alert-view'
import { type ThemeColors, useTheme } from '../../theme'

// What the cards and the detail of the Alertes tab share.

export type Position = { lat: number; lon: number }
export type LocateAlert = (alert: { id: string; lat: number; lon: number }) => void

// « il y a 2 min », or nothing when the server gave no date.
export function useAgo(value: Date | string | null): string | null {
	const { t } = useTranslation()
	const date = toDate(value)
	return date ? t('field.alerts.ago', { time: formatAgeSince(t, date) }) : null
}

// « à 1,2 km de vous » (« À … » as a title), or nothing without both positions.
export function useDistance(
	me: Position | null,
	alert: ResponderAlert,
	asTitle = false,
): string | null {
	const { t, i18n } = useTranslation()
	const meters = distanceFromMe(me, alert)
	if (meters === null) return null
	const distance = formatDistanceMeters(meters, i18n.language)
	return t(asTitle ? 'field.alerts.distanceFromYouTitle' : 'field.alerts.distanceFromYou', {
		distance,
	})
}

export type AlertTone = { surface: string; edge: string; text: string }

function alertTones(colors: ThemeColors): Record<AlertSeverity, AlertTone> {
	return {
		distress: {
			surface: colors.dangerFill,
			edge: colors.dangerFill,
			text: colors.destructiveForeground,
		},
		doubt: {
			surface: colors.warningSurface,
			edge: colors.warningDivider,
			text: colors.warningText,
		},
		info: { surface: colors.card, edge: colors.border, text: colors.foreground },
	}
}

// Red for a SOS, amber for a doubt, neutral for an information, in both themes.
export function useAlertTone(alert: ResponderAlert): AlertTone {
	const { colors } = useTheme()
	return alertTones(colors)[alertSeverity(alert.cause)]
}

// « Prise en charge par Joël Grange », or « Vous vous en occupez » when it is you.
export function takenByLabel(t: TFunction, alert: ResponderAlert, myUserId: string | null): string {
	if (myUserId !== null && alert.acknowledgedBy === myUserId) return t('field.alerts.takenByYou')
	return alert.acknowledgedByName
		? t('field.alerts.stateAcknowledgedBy', { name: alert.acknowledgedByName })
		: t('field.alerts.stateAcknowledged')
}
