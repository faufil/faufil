// The notifications that leave on their own: those an iPhone clears when the
// app opens, and all of them at sign-out. Like the rest of the provider, a missing native module
// makes them no-ops rather than crashes.
import notifyKit from 'react-native-notify-kit'

import { warnOnce } from '../warn-once'
import type { NotificationData } from './types'

const warn = warnOnce('notifications')

export async function cancelDisplayedWhere(
	picks: (data: NotificationData) => boolean,
): Promise<void> {
	try {
		const displayed = await notifyKit.getDisplayedNotifications()
		const ids = displayed.flatMap(({ id, notification }) =>
			id && picks(notification.data ?? {}) ? [id] : [],
		)
		if (ids.length > 0) await notifyKit.cancelDisplayedNotifications(ids)
	} catch (error) {
		warn('cancelDisplayedWhere unavailable', error)
	}
}

export async function cancelAllNotifications(): Promise<void> {
	try {
		await notifyKit.cancelAllNotifications()
	} catch (error) {
		warn('cancelAllNotifications unavailable', error)
	}
}
