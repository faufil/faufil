import { NavigationContext } from '@react-navigation/native'
import { useContext, useEffect, useRef } from 'react'
import { BackHandler } from 'react-native'

// Android back (gesture or button) closes one thing on screen while `active`.
// `BackHandler` calls the last registered listener first, so a listener added when the
// thing opens runs before the operation-wide one in `useOperationDeparture`. A screen
// that is mounted but not shown (another tab, a screen pushed above) lets the press
// through. Without a navigator around it (a screen's own tests), it always handles it.
export function useBackPress(active: boolean, onBack: () => void): void {
	const navigation = useContext(NavigationContext)
	const onBackRef = useRef(onBack)
	onBackRef.current = onBack

	useEffect(() => {
		if (!active) return
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			if (navigation && !navigation.isFocused()) return false
			onBackRef.current()
			return true
		})
		return () => subscription.remove()
	}, [active, navigation])
}
