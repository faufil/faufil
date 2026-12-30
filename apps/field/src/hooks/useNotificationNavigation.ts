import { useCallback, useEffect, useState } from 'react'

import { isNotificationAction } from '@faufil/domain'

import { notificationProvider } from '../lib/notifications'
import { keepInAppAction } from '../lib/notifications/in-app-action'
import type { NotificationData } from '../lib/notifications/types'

// The tabs a notification opens, a closed union so `extractTarget` below can't hand back a
// `data.target` value MainTabs doesn't know how to navigate to.
export type NotificationNavigationTarget = 'Messages' | 'Me' | 'Map' | 'Alerts'

function extractTarget(data: NotificationData | undefined): NotificationNavigationTarget | null {
	const target = data?.target
	return target === 'Messages' || target === 'Me' || target === 'Map' || target === 'Alerts'
		? target
		: null
}

// Mirrors useResetPasswordDeepLink.ts's own shape ("external event →
// reactive state, consumed once by whoever owns navigation"): checks whether
// the app was cold-launched by tapping a notification
// (getInitialNotificationData), then keeps listening for a press while the
// app is already running (onNotificationPress). MainTabs (which owns the tab
// navigator) reads `target` and imperatively switches to that tab, then calls
// `clear()` — same division of responsibility as that hook's own
// `token`/`clear`. The tab comes from the pressed notification's own
// `data.target` (see ../lib/notifications/index.ts).
export function useNotificationNavigation() {
	const [pressed, setPressed] = useState<{
		target: NotificationNavigationTarget
		logEntryId: string | null
	} | null>(null)

	// Also the app's own message for a notification shown app open.
	const open = useCallback((data: NotificationData | undefined) => {
		// A button: the screen that does its gesture takes it (useNotificationActions.ts). « Ouvrir »
		// is a tap (useOperationOpenedNotification.ts).
		if (isNotificationAction(data?.action) && data?.action !== 'open') {
			void keepInAppAction(data)
			return
		}
		const resolved = extractTarget(data)
		// The Journal entry the push speaks of: the Alerte to open.
		const logEntryId = typeof data?.logEntryId === 'string' ? data.logEntryId : null
		if (resolved) setPressed({ target: resolved, logEntryId })
	}, [])
	useEffect(() => {
		notificationProvider.getInitialNotificationData('navigation').then(open)
		return notificationProvider.onNotificationPress(open)
	}, [open])

	return {
		open,
		target: pressed?.target ?? null,
		logEntryId: pressed?.logEntryId ?? null,
		clear: () => setPressed(null),
	}
}
