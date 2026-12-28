import { formatAgeSince } from '@faufil/i18n'
import type { TFunction } from 'i18next'
import {
	BellOff,
	CloudOff,
	Flag,
	type LucideIcon,
	MapPinOff,
	PauseCircle,
} from 'lucide-react-native'
import { Linking } from 'react-native'

import type { StatusBannerKind } from '../lib/status-banners'

export interface StatusBannerRow {
	icon: LucideIcon
	title: string
	body: string
	action?: { label: string; onPress: () => void }
}

export interface StatusBannerRowContext {
	t: TFunction
	liaisonDownForMs: number | null
	onRetryLiaison: () => void
	onAllowLocation: () => void
	onResume: () => void
	soloEndedByClosure: boolean
}

// What each state of the status banner says, and its action (StatusBanner.tsx).
export function statusBannerRow(
	kind: StatusBannerKind,
	ctx: StatusBannerRowContext,
): StatusBannerRow {
	const { t, liaisonDownForMs, onRetryLiaison, onAllowLocation, onResume } = ctx
	const closedBody = ctx.soloEndedByClosure ? 'soloEndedByClosure' : 'trackingStopped'

	switch (kind) {
		case 'liaison-lost':
			return {
				icon: CloudOff,
				title: t('field.liaison.lostTitle'),
				body:
					liaisonDownForMs === null
						? t('field.statusBanner.liaisonBodyUnknown')
						: t('field.statusBanner.liaisonBody', {
								age: formatAgeSince(t, new Date(Date.now() - liaisonDownForMs)),
							}),
				action: { label: t('field.statusBanner.retry'), onPress: onRetryLiaison },
			}
		case 'location-denied':
			return {
				icon: MapPinOff,
				title: t('field.permission.title'),
				body: t('field.statusBanner.positionNotSent'),
				action: { label: t('field.statusBanner.allow'), onPress: onAllowLocation },
			}
		case 'notifications-off': // Only the settings can allow them again
			return {
				icon: BellOff,
				title: t('field.statusBanner.notificationsOffTitle'),
				body: t('field.statusBanner.notificationsOffBody'),
				action: {
					label: t('field.statusBanner.allow'),
					onPress: () => void Linking.openSettings(),
				},
			}
		case 'moyen-unavailable':
			return {
				icon: PauseCircle,
				title: t('field.unavailableBanner.title'),
				body: t('field.statusBanner.positionNotSent'),
				action: { label: t('field.statusBanner.resume'), onPress: onResume },
			}
		case 'closed':
			return {
				icon: Flag,
				title: t('field.operationClosedBanner.title'),
				body: t(`field.statusBanner.${closedBody}`),
			}
	}
}
