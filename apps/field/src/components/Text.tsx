import type { Ref } from 'react'
import {
	Text as RNText,
	TextInput as RNTextInput,
	type TextInputProps,
	type TextProps,
} from 'react-native'

import { fontFamily } from '../theme'

// Drop-in replacements for React Native's own `Text`/`TextInput` that default
// `fontFamily` to the design system's text face (Lato) instead of each platform's
// system font (theme/index.ts says why static faces are bundled). Placed first in the
// style array so any `fontFamily` the caller's own `style` sets (a bold face, or
// `fontFamily.heading.*` for a title) still wins.
// `ref` passes through (React 19), so a sheet title can take the screen reader.
export function Text({ style, ...props }: TextProps & { ref?: Ref<RNText> }) {
	return <RNText style={[{ fontFamily: fontFamily.normal }, style]} {...props} />
}

export function TextInput({ style, ...props }: TextInputProps) {
	return <RNTextInput style={[{ fontFamily: fontFamily.normal }, style]} {...props} />
}
