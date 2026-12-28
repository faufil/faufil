import { createContext } from 'react'

// A screen's touches, for the « ? » tips drawn inside it (a tap on the map closes
// the tip). Also read by the map sheets drawn from MainTabs (MapSheetPortal).
export interface ScreenTouch {
	onTouchStart: () => void
	subscribe: (listener: () => void) => () => void
}

export const ScreenTouchContext = createContext<ScreenTouch | null>(null)
