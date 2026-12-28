import { DarkTheme, DefaultTheme, type Theme } from '@react-navigation/native'

import type { ColorScheme, ThemeColors } from './tokens'

// React Navigation paints the screen behind each transition and the stack's
// own chrome: in the dark theme they must not flash white.
export function navigationTheme({
	scheme,
	colors,
}: { scheme: ColorScheme; colors: ThemeColors }): Theme {
	const base = scheme === 'dark' ? DarkTheme : DefaultTheme
	return {
		...base,
		colors: {
			...base.colors,
			primary: colors.primary,
			background: colors.background,
			card: colors.card,
			text: colors.foreground,
			border: colors.border,
			notification: colors.destructive,
		},
	}
}
