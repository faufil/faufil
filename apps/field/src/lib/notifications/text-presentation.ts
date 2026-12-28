import { AndroidStyle, AndroidVisibility, type NotificationAndroid } from 'react-native-notify-kit'

// Android: expanded, the notification shows its whole text; on a lock screen the
// person set to hide content, Android shows none of it.
export function androidTextFields(body: string, silentUpdate?: boolean): NotificationAndroid {
	return {
		style: { type: AndroidStyle.BIGTEXT as const, text: body },
		visibility: AndroidVisibility.PRIVATE,
		// A late text replacing a notification already shown: no second ring.
		...(silentUpdate ? { onlyAlertOnce: true } : {}),
	}
}

// iPhone, app open: the replacement is listed, without sound or banner.
export const QUIET_IOS_UPDATE = {
	ios: {
		foregroundPresentationOptions: {
			alert: false,
			badge: false,
			sound: false,
			banner: false,
			list: true,
		},
		interruptionLevel: 'passive',
	},
} as const
