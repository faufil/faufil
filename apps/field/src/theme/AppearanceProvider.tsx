import { type ReactNode, createContext, useCallback, useContext, useMemo, useState } from 'react'
import { Appearance, useColorScheme } from 'react-native'

import {
	DEFAULT_THEME_PREFERENCE,
	type ThemePreference,
	nativeColorScheme,
	persistThemePreference,
	resolveColorScheme,
} from '../lib/theme-preference'
import { ThemeProvider } from './ThemeProvider'
import { StatusBarStyleProvider } from './light-status-bar'

// The « Thème » setting, applied app-wide. Keyboards, native dialogs and pickers
// follow it through `Appearance.setColorScheme`; with « Système » they follow the phone,
// and so does `useColorScheme`, so a change on the phone applies without a restart.

interface ThemePreferenceValue {
	preference: ThemePreference
	setPreference: (preference: ThemePreference) => void
}

const ThemePreferenceContext = createContext<ThemePreferenceValue>({
	preference: DEFAULT_THEME_PREFERENCE,
	setPreference: () => {},
})

/** Called once the stored choice is read, before the first screen: no light flash. */
export function applyThemePreference(preference: ThemePreference): void {
	Appearance.setColorScheme(nativeColorScheme(preference))
}

export function AppearanceProvider({
	initialPreference,
	children,
}: {
	initialPreference: ThemePreference
	children: ReactNode
}) {
	const [preference, setPreferenceState] = useState(initialPreference)
	const scheme = resolveColorScheme(preference, useColorScheme())
	const setPreference = useCallback((next: ThemePreference) => {
		applyThemePreference(next)
		setPreferenceState(next)
		void persistThemePreference(next)
	}, [])
	const value = useMemo(() => ({ preference, setPreference }), [preference, setPreference])
	return (
		<ThemePreferenceContext.Provider value={value}>
			<StatusBarStyleProvider scheme={scheme}>
				<ThemeProvider scheme={scheme}>{children}</ThemeProvider>
			</StatusBarStyleProvider>
		</ThemePreferenceContext.Provider>
	)
}

export function useThemePreference(): ThemePreferenceValue {
	return useContext(ThemePreferenceContext)
}
