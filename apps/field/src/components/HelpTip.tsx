import { CircleHelp } from 'lucide-react-native'
import { useContext, useEffect, useRef, useState } from 'react'
import { BackHandler, StyleSheet, TouchableOpacity, View, type ViewProps } from 'react-native'

import { type ScreenTouch, ScreenTouchContext } from '../lib/screen-touch'
import { useTheme } from '../theme'
import { TipBubble } from './TipBubble'

// An explanation goes in a « ? » pastille, never in text left on screen
// (README of docs/design-refs/1648-carte-terrain). Not a `Modal`: a window of its own
// would swallow the next touch, SOS included, which is why the map uses none.

// The screen's root view. `onTouchStart` only listens: the view never becomes the
// responder, so no touch is taken from the map or SOS.
export function ScreenTouchRoot(props: Omit<ViewProps, 'onTouchStart'>) {
	const [screenTouch] = useState<ScreenTouch>(() => {
		const listeners = new Set<() => void>()
		return {
			onTouchStart: () => {
				for (const listener of listeners) listener()
			},
			subscribe: (listener) => {
				listeners.add(listener)
				return () => listeners.delete(listener)
			},
		}
	})
	return (
		<ScreenTouchContext.Provider value={screenTouch}>
			<View {...props} onTouchStart={screenTouch.onTouchStart} />
		</ScreenTouchContext.Provider>
	)
}

// It closes on a second tap of the « ? », on a tap anywhere else in the container that
// spreads `containerProps` or in the screen under a `ScreenTouchProvider` (the map), and
// on Android's Back.
export function useHelpTip() {
	const [open, setOpen] = useState(false)
	// Whether the tip was open when the current touch began. The container's touch
	// closes it before the « ? » press fires, so the press must know it was open, or a
	// second tap would close and reopen it.
	const openAtTouchRef = useRef<boolean | null>(null)
	const screenTouch = useContext(ScreenTouchContext)

	useEffect(() => {
		if (!screenTouch) return
		// Only closes: a touch on the « ? » also reaches the container, which records the
		// state from before it for `toggle`.
		return screenTouch.subscribe(() => setOpen(false))
	}, [screenTouch])

	useEffect(() => {
		if (!open) return
		// Registered after the sheet's own handler, so called before it: Back closes the
		// tip, not the sheet.
		const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
			setOpen(false)
			return true
		})
		return () => subscription.remove()
	}, [open])

	return {
		open,
		containerProps: {
			onTouchStart: () => {
				openAtTouchRef.current = open
				if (open) setOpen(false)
			},
		},
		toggle: () => {
			// No touch before the press (a screen reader activation): the state as it is.
			const wasOpen = openAtTouchRef.current ?? open
			openAtTouchRef.current = null
			setOpen(!wasOpen)
		},
	}
}

interface Props {
	// What the « ? » is about, for the screen reader (« Aide : Dangereux »).
	label: string
	text: string
	open: boolean
	onToggle: () => void
}

export function HelpTip({ label, text, open, onToggle }: Props) {
	const { colors } = useTheme()
	return (
		<View>
			<TouchableOpacity
				style={styles.button}
				onPress={onToggle}
				accessibilityRole="button"
				accessibilityLabel={label}
				accessibilityState={{ expanded: open }}
				testID="help-tip-button"
			>
				<CircleHelp size={22} color={colors.mutedIcon} />
			</TouchableOpacity>
			{open && <TipBubble text={text} />}
		</View>
	)
}

const styles = StyleSheet.create({
	button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})
