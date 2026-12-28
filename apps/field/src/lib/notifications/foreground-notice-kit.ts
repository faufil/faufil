import notifyKit, { EventType } from 'react-native-notify-kit'

import { Platform } from 'react-native'

import { warnOnce } from '../warn-once'
import { type ForegroundNotice, toForegroundNotice } from './foreground-notice'

const warn = warnOnce('notifications')

// notify-kit emits DELIVERED when iOS presents one of its notifications with the app open
// (its willPresent handler). Android never needs the app's message: nothing listens there.
export function listenForegroundNotices(listener: (notice: ForegroundNotice) => void): () => void {
	if (Platform.OS !== 'ios') return () => {}
	try {
		return notifyKit.onForegroundEvent(({ type, detail }) => {
			if (type !== EventType.DELIVERED) return
			const notice = toForegroundNotice(detail.notification)
			if (notice) listener(notice)
		})
	} catch (error) {
		warn('onForegroundNotice unavailable', error)
		return () => {}
	}
}
