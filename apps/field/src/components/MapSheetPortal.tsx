import { NavigationContext, NavigationRouteContext } from '@react-navigation/native'
import {
	type ContextType,
	type ReactNode,
	createContext,
	useContext,
	useEffect,
	useLayoutEffect,
	useState,
	useSyncExternalStore,
} from 'react'
import { StyleSheet, View } from 'react-native'

import { useMapSheetOpen } from '../lib/map-sheet-presence'
import { ScreenTouchContext } from '../lib/screen-touch'

// A map sheet rises over the map and over the bottom of the screen (banners,
// Sortie en solo, tabs), which stays laid out under it: opening a sheet must not resize
// the map. The sheets live in MapScreen, which stops above the tabs, so they are drawn
// higher up, in MainTabs, through this portal. Not a `Modal`: it would swallow the SOS.
// Without a host (tests, a screen outside MainTabs) a sheet draws in place.

interface Entry {
	key: number
	node: ReactNode
}

interface PortalStore {
	put: (key: number, node: ReactNode) => void
	remove: (key: number) => void
	entries: () => Entry[]
	setBarHeight: (height: number) => void
	barHeight: () => number
	subscribe: (listener: () => void) => () => void
}

function createPortalStore(): PortalStore {
	let entries: Entry[] = []
	let barHeight = 0
	const listeners = new Set<() => void>()
	const emit = () => {
		for (const listener of listeners) listener()
	}
	return {
		put: (key, node) => {
			const known = entries.some((entry) => entry.key === key)
			entries = known
				? entries.map((entry) => (entry.key === key ? { key, node } : entry))
				: [...entries, { key, node }]
			emit()
		},
		remove: (key) => {
			entries = entries.filter((entry) => entry.key !== key)
			emit()
		},
		entries: () => entries,
		setBarHeight: (height) => {
			if (height === barHeight) return
			barHeight = height
			emit()
		},
		barHeight: () => barHeight,
		subscribe: (listener) => {
			listeners.add(listener)
			return () => {
				listeners.delete(listener)
			}
		},
	}
}

const PortalContext = createContext<PortalStore | null>(null)

export function MapSheetPortalProvider({ children }: { children: ReactNode }) {
	const [store] = useState(createPortalStore)
	return <PortalContext.Provider value={store}>{children}</PortalContext.Provider>
}

const NO_ENTRIES: Entry[] = []
const subscribeNowhere = () => () => {}

// Drawn over the whole of MainTabs, after the tabs and before the SOS veil.
export function MapSheetHost() {
	const store = useContext(PortalContext)
	const entries = useSyncExternalStore(
		store?.subscribe ?? subscribeNowhere,
		store?.entries ?? (() => NO_ENTRIES),
	)
	return (
		<>
			{entries.map((entry) => (
				<View key={entry.key} style={StyleSheet.absoluteFill} pointerEvents="box-none">
					{entry.node}
				</View>
			))}
		</>
	)
}

let nextKey = 0

// Whether the screen this sheet belongs to is the one on display: a sheet opened on the
// Map tab must not stay over another tab (a notification switching tabs).
function useScreenFocused(navigation: ContextType<typeof NavigationContext>): boolean {
	const [focused, setFocused] = useState(() => navigation?.isFocused() ?? true)
	useEffect(() => {
		if (!navigation) return
		setFocused(navigation.isFocused())
		const offFocus = navigation.addListener('focus', () => setFocused(true))
		const offBlur = navigation.addListener('blur', () => setFocused(false))
		return () => {
			offFocus()
			offBlur()
		}
	}, [navigation])
	return focused
}

// Sends a sheet to the host, carrying the contexts it reads from the screen it was opened
// in: navigation, route, and the screen's touches (a tap in the sheet closes the map's
// « ? » tips, as when the sheet was drawn inside the screen).
export function ToMapSheetHost({ children }: { children: ReactNode }) {
	const store = useContext(PortalContext)
	const navigation = useContext(NavigationContext)
	const route = useContext(NavigationRouteContext)
	const screenTouch = useContext(ScreenTouchContext)
	const focused = useScreenFocused(store ? navigation : undefined)
	const [key] = useState(() => ++nextKey)

	const node = (
		<NavigationContext.Provider value={navigation}>
			<NavigationRouteContext.Provider value={route}>
				<ScreenTouchContext.Provider value={screenTouch}>
					<View
						testID="map-sheet-portal"
						style={[StyleSheet.absoluteFill, !focused && styles.hidden]}
						pointerEvents="box-none"
						onTouchStart={screenTouch?.onTouchStart}
					>
						{children}
					</View>
				</ScreenTouchContext.Provider>
			</NavigationRouteContext.Provider>
		</NavigationContext.Provider>
	)

	// Every render: the sheet's content follows its props.
	useLayoutEffect(() => {
		store?.put(key, node)
	})
	useLayoutEffect(() => () => store?.remove(key), [store, key])

	return store ? null : <>{children}</>
}

// The part of the bottom of the screen under the map (banners, Sortie en solo, tabs),
// covered by a sheet drawn from the host. 0 without a host: the sheet then stops at the
// screen's own bottom.
export function useBarUnderMapSheetHeight(): number {
	const store = useContext(PortalContext)
	return useSyncExternalStore(store?.subscribe ?? subscribeNowhere, store?.barHeight ?? (() => 0))
}

// The bottom of the screen (planche 12). It stays laid out under an open map sheet, so the
// map keeps its size, but can't be touched or read until the sheet closes. On other tabs
// it is live.
export function UnderMapSheet({
	state,
	children,
}: {
	state: { index: number; routes: { name: string }[] }
	children: ReactNode
}) {
	const store = useContext(PortalContext)
	const covered = useMapSheetOpen() && state.routes[state.index]?.name === 'Map'
	return (
		<View
			testID="under-map-sheet"
			pointerEvents={covered ? 'none' : 'auto'}
			accessibilityElementsHidden={covered}
			importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
			onLayout={(event) => store?.setBarHeight(event.nativeEvent.layout.height)}
		>
			{children}
		</View>
	)
}

const styles = StyleSheet.create({
	hidden: { display: 'none' },
})
