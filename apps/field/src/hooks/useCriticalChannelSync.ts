import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Platform } from 'react-native'

import { ensureFamilyNotificationChannels, getCriticalAlertState } from '../lib/notifications'
import { loadPushRegistration } from '../lib/notifications/device-address'
import { useTRPCClient } from '../lib/trpc'
import { useAppStateActive } from './useAppStateActive'

// Do Not Disturb access is granted or revoked in the system settings, while the app is
// in the background or closed. On start and on every return: repair the critical channel, then
// tell the server, which sends an ordinary push to a device it believes cannot pierce.
export function useCriticalChannelSync(): void {
	const trpcClient = useTRPCClient()
	const { t } = useTranslation()
	const active = useAppStateActive()
	const reported = useRef<boolean | null>(null)

	useEffect(() => {
		if (!active) return
		const sync = async () => {
			await ensureFamilyNotificationChannels(t)
			const criticalGranted = (await getCriticalAlertState()) === 'granted'
			if (criticalGranted === reported.current) return
			// Not registered yet: the registration itself will carry the value.
			const registration = await loadPushRegistration()
			if (!registration) return
			await trpcClient.device.register.mutate({
				...registration,
				platform: Platform.OS === 'ios' ? 'ios' : 'android',
				criticalGranted,
			})
			reported.current = criticalGranted
		}
		void sync().catch((error) => console.warn('[push] critical channel sync failed', error))
	}, [active, t, trpcClient])
}
