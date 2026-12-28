import { NavigationContext } from '@react-navigation/native'
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { LayoutChangeEvent, View } from 'react-native'
import {
	KeyboardEvents,
	useWindowDimensions as useKeyboardWindowDimensions,
} from 'react-native-keyboard-controller'
import { logDiagnosticEvent } from './diagnostic-log'

// The `keyboardVerticalOffset` that `KeyboardAvoidingComposerView`
// hands to the library. The library's padding is
// `max(frame.y + frame.height - (screenHeight - keyboardHeight - offset), 0)`, with
// `frame.y` taken from `onLayout` (relative to the parent). Passing
// `offset = y in the window - onLayout y` turns `frame.y` into the window position.
//
// The window position comes from `measureInWindow`, which reads the layout tree.
// `automaticOffset` read it from the native view instead (`viewPositionInWindow`),
// once per size change: on Android that read can land before the views are mounted,
// or while the tab is detached (y = 0), and the wrong value stayed until the next
// size change. Here the position is measured again on every `onLayout` and every
// keyboard opening, so a wrong value does not stay.
export function keyboardVerticalOffsetFor(windowY: number, layoutY: number): number {
	return windowY - layoutY
}

type Layout = { y: number; height: number }

function measureInWindow(node: View | null): Promise<Layout | null> {
	return new Promise((resolve) => {
		if (!node) {
			resolve(null)
			return
		}
		node.measureInWindow((_x, y, _width, height) => resolve({ y, height }))
	})
}

export function useKeyboardWindowOffset() {
	const ref = useRef<View>(null)
	// The wrapper around the list and the composer: its bottom edge is the field's.
	const contentRef = useRef<View>(null)
	const layoutRef = useRef<Layout | null>(null)
	const offsetRef = useRef(0)
	const [offset, setOffset] = useState(0)
	const navigation = useContext(NavigationContext)
	const { height: screenHeight } = useKeyboardWindowDimensions()

	const measure = useCallback(async () => {
		const layout = layoutRef.current
		const position = await measureInWindow(ref.current)
		if (!layout || !position) return null
		const next = keyboardVerticalOffsetFor(position.y, layout.y)
		offsetRef.current = next
		setOffset(next)
		return { layout, windowY: position.y }
	}, [])

	const onLayout = useCallback(
		(event: LayoutChangeEvent) => {
			const { y, height } = event.nativeEvent.layout
			layoutRef.current = { y, height }
			void measure()
		},
		[measure],
	)

	// Temporary: one line per keyboard opening, only while Messages is the
	// displayed screen, so the device trial can say why if it fails. Remove once the
	// trial passes. Without a navigator (tests, a screen outside the tabs) the view is
	// the one on screen.
	const logOpened = useCallback(
		async (keyboardHeight: number) => {
			if (navigation && !navigation.isFocused()) return
			const measured = await measure()
			const content = await measureInWindow(contentRef.current)
			if (!measured || !content) return
			const overlap = content.y + content.height - (screenHeight - keyboardHeight)
			logDiagnosticEvent(
				'info',
				`[keyboard#1248] windowY=${measured.windowY} layout.y=${measured.layout.y} ` +
					`layout.height=${measured.layout.height} keyboardHeight=${keyboardHeight} ` +
					`offset=${offsetRef.current} overlap=${overlap}`,
			)
		},
		[navigation, measure, screenHeight],
	)

	useEffect(() => {
		const willShow = KeyboardEvents.addListener('keyboardWillShow', () => void measure())
		const didShow = KeyboardEvents.addListener(
			'keyboardDidShow',
			(event) => void logOpened(event.height),
		)
		return () => {
			willShow.remove()
			didShow.remove()
		}
	}, [measure, logOpened])

	return { ref, contentRef, onLayout, offset }
}
