import { type ReactNode, createContext, useContext } from 'react'
import { StyleSheet } from 'react-native'

import { type ColorScheme, type ThemeColors, themeColors } from './tokens'

interface ThemeValue {
	scheme: ColorScheme
	colors: ThemeColors
}

const LIGHT: ThemeValue = { scheme: 'light', colors: themeColors.light }
const DARK: ThemeValue = { scheme: 'dark', colors: themeColors.dark }

// Light by default, so a component rendered without the provider (a unit test, an
// early boot screen) gets the same colors it always had.
const ThemeContext = createContext<ThemeValue>(LIGHT)

// `scheme` comes from AppearanceProvider, the « Thème » setting.
export function ThemeProvider({
	scheme,
	children,
}: {
	scheme: ColorScheme
	children: ReactNode
}) {
	return (
		<ThemeContext.Provider value={scheme === 'dark' ? DARK : LIGHT}>
			{children}
		</ThemeContext.Provider>
	)
}

export function useTheme(): ThemeValue {
	return useContext(ThemeContext)
}

type NamedStyles<T> = StyleSheet.NamedStyles<T>

/**
 * Declares a component's styles once, at module level, as a function of the theme colors,
 * and returns the hook that reads them:
 *
 *     const useStyles = themedStyles((colors) => ({ card: { backgroundColor: colors.card } }))
 *     // in the component: const styles = useStyles()
 *
 * Each scheme's sheet is built on first use and shared by every instance, so a re-render
 * never rebuilds it.
 */
export function themedStyles<T extends NamedStyles<T> | NamedStyles<unknown>>(
	createStyles: (colors: ThemeColors) => T & NamedStyles<T>,
): () => T {
	const sheets: Partial<Record<ColorScheme, T>> = {}
	return function useStyles() {
		const { scheme } = useTheme()
		sheets[scheme] ??= StyleSheet.create(createStyles(themeColors[scheme]))
		return sheets[scheme]
	}
}
