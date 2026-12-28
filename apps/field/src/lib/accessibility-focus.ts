import { type RefObject, useRef } from 'react'
import { AccessibilityInfo, findNodeHandle } from 'react-native'

type Focusable = RefObject<unknown>

// Moves the screen reader onto an element. A no-op when the element is gone.
export function focusElement(ref: Focusable | null | undefined) {
	const node = ref?.current
	if (!node) return
	// biome-ignore lint/suspicious/noExplicitAny: findNodeHandle takes any host instance.
	const handle = findNodeHandle(node as any)
	if (handle != null) AccessibilityInfo.setAccessibilityFocus(handle)
}

// The element a map sheet was opened from, so closing it returns the screen
// reader there. Set by the control just before it opens the sheet; read once, by the
// sheet, when it opens.
let origin: Focusable | null = null

export function rememberSheetOrigin(ref: Focusable) {
	origin = ref
}

// The props for a control that opens a map sheet: it remembers itself, then opens it.
export function useSheetOrigin(onOpen: () => void) {
	const ref = useRef(null)
	const onPress = () => {
		rememberSheetOrigin(ref)
		onOpen()
	}
	return { ref, onPress }
}

export function takeSheetOrigin(): Focusable | null {
	const taken = origin
	origin = null
	return taken
}
