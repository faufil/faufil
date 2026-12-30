import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

import { onConnectivityChange, readConnectivity } from '../lib/connectivity'
import { distrustTrackingNotifications } from '../lib/notifications/tracking-render'

// The network for the tracking notification, and a count of returns to the foreground.
//
// NetInfo can miss the network coming back when Android cut it for an app in the background.
// So each return to the foreground asks Android again, and the render that follows (`resumed`
// changes) redoes the display or the removal without trusting what it thinks is on screen.
export function useTrackingNetwork(): { online: boolean | null; resumed: number } {
	const [online, setOnline] = useState<boolean | null>(null)
	const [resumed, setResumed] = useState(0)
	useEffect(() => onConnectivityChange((state) => setOnline(state.online)), [])
	useEffect(() => {
		const subscription = AppState.addEventListener('change', (next) => {
			if (next !== 'active') return
			void readConnectivity({ refresh: true }).then((state) => {
				distrustTrackingNotifications()
				setOnline(state.online)
				setResumed((count) => count + 1)
			})
		})
		return () => subscription.remove()
	}, [])
	return { online, resumed }
}
