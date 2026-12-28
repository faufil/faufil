import { type RefObject, useEffect, useRef } from 'react'
import { Keyboard } from 'react-native'

// On iPhone the Messages list's `onLayout` can miss the keyboard: its padding is
// animated off the JS thread. Once the keyboard has settled, a reader who was at the bottom
// is put back on the last message.
export function useRepinOnKeyboard(isAtBottomRef: RefObject<boolean>, scrollToEnd: () => void) {
	const scrollToEndRef = useRef(scrollToEnd)
	scrollToEndRef.current = scrollToEnd

	useEffect(() => {
		const repin = () => {
			if (isAtBottomRef.current) scrollToEndRef.current()
		}
		const shown = Keyboard.addListener('keyboardDidShow', repin)
		const hidden = Keyboard.addListener('keyboardDidHide', repin)
		return () => {
			shown.remove()
			hidden.remove()
		}
	}, [isAtBottomRef])
}
