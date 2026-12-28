import { useCallback, useEffect, useState } from 'react'

import { notificationProvider } from '../lib/notifications'
import type { ForegroundNotice } from '../lib/notifications/foreground-notice'
import type { NotificationData } from '../lib/notifications/types'
import { useScreenReaderEnabled } from './useScreenReaderEnabled'
import { useToastCountdown } from './useToastCountdown'

export const FOREGROUND_NOTICE_DURATION_MS = 6_000
// Long enough for VoiceOver to read it and for the user to reach it, without staying over
// the map for good.
export const FOREGROUND_NOTICE_SCREEN_READER_DURATION_MS = 15_000

// The app's own message for a notification iOS showed without a banner, app open.
// The latest one is on screen. Touching it opens what the notification would have opened:
// `onOpen` is the same entry point as a press on the notification itself.
export function useForegroundNotice(onOpen: (data: NotificationData | undefined) => void) {
	const [notice, setNotice] = useState<ForegroundNotice | null>(null)
	const screenReaderActive = useScreenReaderEnabled()

	useEffect(() => notificationProvider.onForegroundNotice(setNotice), [])

	const dismiss = useCallback(() => setNotice(null), [])
	useToastCountdown(
		notice?.key,
		screenReaderActive
			? FOREGROUND_NOTICE_SCREEN_READER_DURATION_MS
			: FOREGROUND_NOTICE_DURATION_MS,
		dismiss,
	)

	const open = useCallback(() => {
		if (!notice) return
		setNotice(null)
		onOpen(notice.data)
	}, [notice, onOpen])

	return { notice, open, dismiss }
}
