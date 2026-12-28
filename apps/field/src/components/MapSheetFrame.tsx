import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { KeyboardStickyView } from 'react-native-keyboard-controller'

// Fills the screen and lays the sheet at its foot, so the sheet's 85% cap still has
// something to be 85% of; touches outside the sheet go through to the map. A
// sheet with a text field rises with the keyboard, so neither the field nor the button
// under it is covered.
export function MapSheetFrame({
	followsKeyboard,
	bottomInset,
	children,
}: {
	followsKeyboard: boolean
	// The bottom safe area the sheet pads for, already covered once over the keyboard.
	bottomInset: number
	children: ReactNode
}) {
	return (
		<KeyboardStickyView
			style={styles.frame}
			pointerEvents="box-none"
			enabled={followsKeyboard}
			offset={{ closed: 0, opened: bottomInset }}
		>
			{children}
		</KeyboardStickyView>
	)
}

// Not scrollable when the body is itself a virtualised list (300 POI types),
// which a ScrollView around it would render all at once.
export function MapSheetBody({
	scrollable,
	underHeader,
	children,
}: {
	scrollable: boolean
	underHeader: boolean
	children?: ReactNode
}) {
	const content = [styles.bodyContent, underHeader ? styles.underHeader : null]
	if (!scrollable) return <View style={[styles.body, ...content]}>{children}</View>
	return (
		<ScrollView
			style={styles.body}
			contentContainerStyle={content}
			keyboardShouldPersistTaps="handled"
		>
			{children}
		</ScrollView>
	)
}

const styles = StyleSheet.create({
	frame: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end' },
	body: { flexShrink: 1 },
	bodyContent: { gap: 14 },
	underHeader: { paddingTop: 14 },
})
