import { type ReactNode, createContext, useCallback, useContext, useEffect, useState } from 'react'
import { StatusBar } from 'react-native'

import type { ColorScheme } from './tokens'

// Light status bar icons on a dark screen: the dark theme, or a screen that paints itself
// dark whatever the theme (the red SOS screen), for as long as it is mounted.
// Imperative on purpose: a `<StatusBar>` element would also reset Android's translucent
// bar, which RootProviders forces on.

const HoldContext = createContext<() => () => void>(() => () => {})

export function StatusBarStyleProvider({
	scheme,
	children,
}: {
	scheme: ColorScheme
	children: ReactNode
}) {
	const [holds, setHolds] = useState(0)
	const hold = useCallback(() => {
		setHolds((count) => count + 1)
		return () => setHolds((count) => count - 1)
	}, [])
	const barStyle = scheme === 'dark' || holds > 0 ? 'light-content' : 'dark-content'
	useEffect(() => {
		StatusBar.setBarStyle(barStyle)
	}, [barStyle])
	return <HoldContext.Provider value={hold}>{children}</HoldContext.Provider>
}

/** Light status bar icons while the calling screen is mounted, then the theme's again. */
export function useLightStatusBar(): void {
	const hold = useContext(HoldContext)
	useEffect(() => hold(), [hold])
}
