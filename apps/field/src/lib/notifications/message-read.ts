import { messageNotificationKey } from '@faufil/domain'

import { notificationProvider } from '.'

// A Message leaves the shade once read in the app. The push and the poll
// show it under the same key, so one id covers both.
export function clearMessageNotification(messageId: string): Promise<boolean> {
	return notificationProvider.cancelNotification(messageNotificationKey(messageId))
}
