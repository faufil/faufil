import type { ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import { StyleSheet, View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { useKeyboardWindowOffset } from '../lib/keyboard-window-offset'

// The keyboard handling for the "list above a composer" layout of
// Messages. It wraps the list *and* the composer, so the list shrinks and stays on
// its last message instead of sliding under the keyboard.
//
// `react-native-keyboard-controller` reads `WindowInsets.ime` natively; React
// Native's own `KeyboardAvoidingView` cannot work once edge-to-edge is mandatory
// (Android 15+), because the window no longer resizes.
//
// The library computes its padding from `onLayout`, which is relative to the parent,
// so it needs the distance between the top of the window and this view as
// `keyboardVerticalOffset`. That distance is measured here with
// `measureInWindow`, again on every layout and every keyboard opening, rather than
// by `automaticOffset`, whose single native read could be stale on Android (see
// `keyboard-window-offset.ts`).
export function KeyboardAvoidingComposerView({
	children,
	style,
	testID,
}: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
	const { ref, contentRef, onLayout, offset } = useKeyboardWindowOffset()

	return (
		<KeyboardAvoidingView
			ref={ref}
			onLayout={onLayout}
			testID={testID}
			style={[styles.container, style]}
			behavior="padding"
			keyboardVerticalOffset={offset}
		>
			<View ref={contentRef} testID="keyboard-composer-content" style={styles.content}>
				{children}
			</View>
		</KeyboardAvoidingView>
	)
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	content: { flex: 1 },
})
