import { useEffect, useState } from 'react'
import { Keyboard, Platform } from 'react-native'

// The height the keyboard takes at the bottom of the screen, 0 when closed. iOS
// announces it before it slides in, Android only once it is up.
export function useKeyboardHeight(): number {
	const [height, setHeight] = useState(0)
	useEffect(() => {
		const ios = Platform.OS === 'ios'
		const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (event) =>
			setHeight(event.endCoordinates.height),
		)
		const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
			setHeight(0),
		)
		return () => {
			show.remove()
			hide.remove()
		}
	}, [])
	return height
}
