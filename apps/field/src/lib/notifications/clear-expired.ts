import { AppState, Platform } from 'react-native'

import { notificationProvider } from '.'
import { expiresOnItsOwn } from './notification-expiry'

// An iPhone has no timer to remove a notification after 12 h: what
// would expire on Android (an Information, an arrival, a withdrawn destination) goes when the
// app comes to the front. Returns the unsubscribe.
export function clearExpiredNotificationsWhenActive(): () => void {
	if (Platform.OS !== 'ios') return () => {}
	const clear = () => void notificationProvider.cancelDisplayedWhere(expiresOnItsOwn)
	clear()
	const subscription = AppState.addEventListener('change', (state) => {
		if (state === 'active') clear()
	})
	return () => subscription.remove()
}
