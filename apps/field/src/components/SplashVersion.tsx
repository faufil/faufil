import { StyleSheet, Text } from 'react-native'

import { getAppVersionValue } from '../lib/app-version'
import { fontSize, spacing, themeColors } from '../theme'

// The version, discreet, at the bottom of SplashScreen, in the theme's muted text
// colour (4.5:1 on the card in both schemes, checked by SplashScreen.version.test.tsx).
// Context-free like SplashScreen: no provider is mounted yet.
export const SPLASH_VERSION_COLOR = 'mutedForeground' as const
const UNKNOWN_VERSION = '—'

export function SplashVersion({ dark }: { dark: boolean }) {
	const version = getAppVersionValue()
	if (version === UNKNOWN_VERSION) return null
	const color = themeColors[dark ? 'dark' : 'light'][SPLASH_VERSION_COLOR]
	// No safe-area inset (no provider yet): a fixed bottom margin clears both the Android
	// gesture bar and the iPhone home indicator. The system font is used, so nothing waits
	// for the app's fonts.
	return <Text style={[styles.version, { color }]}>{version}</Text>
}

const styles = StyleSheet.create({
	version: {
		position: 'absolute',
		bottom: spacing[12],
		left: 0,
		right: 0,
		textAlign: 'center',
		fontSize: fontSize.xs,
	},
})
