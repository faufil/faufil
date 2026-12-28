// Whether TalkBack (Android) or VoiceOver (iOS) is currently on, tracked live so
// a toast/banner already on screen reacts to the setting changing mid-session (the real
// TalkBack/VoiceOver testing path: toggled from OS Accessibility settings while the app
// stays open) rather than only at the moment it happened to mount.
import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

export function useScreenReaderEnabled(): boolean {
	const [enabled, setEnabled] = useState(false)

	useEffect(() => {
		let cancelled = false
		// `isScreenReaderEnabled` resolves async — the very first render assumes no screen
		// reader, same as every other visual default in this app until the real value lands.
		AccessibilityInfo.isScreenReaderEnabled().then((value) => {
			if (!cancelled) setEnabled(value)
		})
		const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setEnabled)
		return () => {
			cancelled = true
			subscription.remove()
		}
	}, [])

	return enabled
}
