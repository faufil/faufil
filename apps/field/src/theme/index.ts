import { fontSize, lineHeight, radius, shadow, spacing, toHexPalette } from '@faufil/design-tokens'

export { ThemeProvider, themedStyles, useTheme } from './ThemeProvider'
export { type ColorScheme, type ThemeColors, themeColors } from './tokens'

// Raw color scales, for tests only: scripts/check-field-design-system.mjs refuses them in
// app code, which uses a named token from `./tokens`, with its dark value.
export const palette = toHexPalette()

// Text in Lato, screen, sheet, window and section titles in Outfit, as in App
// Coordination. Static faces, one file per weight (react-native.config.js links
// assets/fonts/ into both native projects): bare React Native resolves `fontFamily` by
// the exact PostScript name (iOS) or file name (Android), not by a weight axis.
// Lato has no semibold: `semibold` uses Lato-Bold, and `medium` Lato-Regular.
//
// The face carries the weight, so the app never sets `fontWeight` (it isn't exported
// below). With a static face both platforms go wrong when it is set: iOS swaps to the
// family member closest to the weight (Lato-Regular + '500' gives Lato-Bold), Android
// looks for `<name>_bold.ttf` from '700' up and falls back to the system font.
export const fontFamily = {
	normal: 'Lato-Regular',
	medium: 'Lato-Regular',
	semibold: 'Lato-Bold',
	bold: 'Lato-Bold',
	heading: {
		semibold: 'Outfit-SemiBold',
		bold: 'Outfit-Bold',
	},
} as const

export { spacing, radius, shadow, fontSize, lineHeight }
