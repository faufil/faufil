import {
	type IosInterruptionLevel,
	type NotificationFamily,
	familySoundFile,
	iosInterruptionLevel,
	isCriticalFamily,
} from '@faufil/domain'
import type { IOSNotificationInterruptionLevel } from 'react-native-notify-kit'

import { Platform } from 'react-native'

import { IN_APP_FOREGROUND_PRESENTATION } from './foreground-notice'
import { iosCriticalFields } from './ios-critical'

// notify-kit spells the levels in camelCase.
const NOTIFY_KIT_LEVEL: Record<IosInterruptionLevel, IOSNotificationInterruptionLevel> = {
	passive: 'passive',
	active: 'active',
	'time-sensitive': 'timeSensitive',
}

// The `ios` block of a notification the app displays: on iPhone the banner gives way
// to the app's own message and the rest stays (foreground-notice.ts), merged with the
// Critical Alert fields, which live under `ios` too. Nothing on Android.
// The family's interruption level and sound file (an Information has none),
// and its badge as the thumbnail (`attachment`, a file iOS may move: see ios-badge-attachment.ts).
// `soundFile` replaces the family's (the next point of a Tournée).
export function iosPresentation(
	family: NotificationFamily,
	attachment?: string,
	soundFile?: string,
) {
	if (Platform.OS !== 'ios') return {}
	const sound = soundFile ?? familySoundFile(family)
	const fields: { ios?: { critical: boolean; criticalVolume: number } } = iosCriticalFields(
		isCriticalFamily(family),
	)
	return {
		ios: {
			...fields.ios,
			interruptionLevel: fields.ios
				? ('critical' as const)
				: NOTIFY_KIT_LEVEL[iosInterruptionLevel(family)],
			...(sound ? { sound } : {}),
			...(attachment ? { attachments: [{ url: attachment }] } : {}),
			foregroundPresentationOptions: { ...IN_APP_FOREGROUND_PRESENTATION, sound: sound !== null },
		},
	}
}
