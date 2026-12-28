import { NavigationContext } from '@react-navigation/native'
import { type ReactElement, type ReactNode, createRef, useContext } from 'react'
import { StyleSheet, Vibration, View } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { SOS_HOLD_MS, useSosHold } from '../hooks/useSosHold'
import { reticlePoint } from '../lib/reticle-point'
import { usePoiAim } from '../screens/MapScreen.PoiCreation'
import { MapSheet } from './MapSheet'
import { MapSheetHost, MapSheetPortalProvider, UnderMapSheet } from './MapSheetPortal'
import { SosButton } from './SosButton'
import { SosOverlay } from './SosOverlay'
import { Text } from './Text'

type Renderer = TestRenderer.ReactTestRenderer

const ON_MAP = { index: 0, routes: [{ name: 'Map' }, { name: 'Me' }] }
const ON_ME = { ...ON_MAP, index: 1 }

beforeEach(() => {
	jest.useFakeTimers()
	jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {})
})

let activeRenderer: Renderer | null = null
afterEach(async () => {
	if (activeRenderer) await act(() => activeRenderer?.unmount())
	activeRenderer = null
	jest.useRealTimers()
	jest.restoreAllMocks()
})

async function render(element: ReactElement) {
	let renderer!: Renderer
	await act(async () => {
		renderer = TestRenderer.create(element)
	})
	activeRenderer = renderer
	return renderer
}

// MainTabs as it is laid out on the Map tab: the screen (map, its sheets, the SOS), the bar
// under it (Sortie en solo, tabs), then the host and the SOS veil over everything.
function Tabs({
	open,
	solo = false,
	state = ON_MAP,
	screen,
	veil,
}: {
	open: boolean
	solo?: boolean
	state?: typeof ON_MAP
	screen?: ReactNode
	veil?: ReactNode
}) {
	return (
		<MapSheetPortalProvider>
			<View testID="tabs-root" style={{ flex: 1 }}>
				<View testID="map-screen" style={{ flex: 1 }}>
					<View testID="map-container" style={{ flex: 1 }} />
					{screen}
					<MapSheet visible={open} onClose={jest.fn()}>
						<Text>Affichage</Text>
					</MapSheet>
				</View>
				<UnderMapSheet state={state}>
					{solo && <View testID="solo-section" style={{ height: 120 }} />}
					<View testID="tab-bar" style={{ height: 56 }} />
				</UnderMapSheet>
				<MapSheetHost />
				{veil}
			</View>
		</MapSheetPortalProvider>
	)
}

const byId = (renderer: Renderer, testID: string) =>
	renderer.root.findAll((node) => node.props.testID === testID && typeof node.type === 'string')

// What decides the map's height: the column of the screen and the bar under it, with the
// style of every view in it. Whether the bar can be touched or read takes no room.
function column(renderer: Renderer) {
	const describe = (node: TestRenderer.ReactTestInstance): unknown => ({
		testID: node.props.testID,
		style: StyleSheet.flatten(node.props.style),
		children: node.children.flatMap((child) =>
			typeof child === 'string' || typeof child.type !== 'string' ? [] : [describe(child)],
		),
	})
	const hosts = (id: string) => byId(renderer, id).map(describe)
	return { screen: hosts('map-screen'), bar: hosts('under-map-sheet') }
}

describe('a map sheet over the tabs', () => {
	it.each([
		['without', false],
		['with', true],
	])('leaves the map its height %s a Sortie en solo', async (_label, solo) => {
		const renderer = await render(<Tabs open={false} solo={solo} />)
		const closed = column(renderer)

		await act(async () => renderer.update(<Tabs open solo={solo} />))
		expect(byId(renderer, 'map-sheet')).toHaveLength(1)
		expect(column(renderer)).toEqual(closed)

		await act(async () => renderer.update(<Tabs open={false} solo={solo} />))
		await act(async () => {
			jest.advanceTimersByTime(1000)
		})
		expect(byId(renderer, 'map-sheet')).toHaveLength(0)
		expect(column(renderer)).toEqual(closed)
	})

	it('draws the sheet from the host, not inside the map screen', async () => {
		const renderer = await render(<Tabs open />)

		const [screen] = byId(renderer, 'map-screen')
		expect(screen.findAll((node) => node.props.testID === 'map-sheet')).toHaveLength(0)
		expect(byId(renderer, 'map-sheet')).toHaveLength(1)
	})

	it('keeps the bottom of the screen mounted, out of reach of touch and screen reader', async () => {
		const renderer = await render(<Tabs open solo />)

		const [bar] = byId(renderer, 'under-map-sheet')
		expect(bar.props.pointerEvents).toBe('none')
		expect(bar.props.accessibilityElementsHidden).toBe(true)
		expect(bar.props.importantForAccessibility).toBe('no-hide-descendants')
		expect(byId(renderer, 'solo-section')).toHaveLength(1)
		expect(byId(renderer, 'tab-bar')).toHaveLength(1)

		await act(async () => renderer.update(<Tabs open={false} solo />))
		expect(byId(renderer, 'under-map-sheet')[0].props.pointerEvents).toBe('auto')
	})

	it('leaves the bar live on another tab', async () => {
		const renderer = await render(<Tabs open state={ON_ME} />)

		expect(byId(renderer, 'under-map-sheet')[0].props.pointerEvents).toBe('auto')
	})

	it('draws a sheet that leaves the tabs alone in place (« Moi » tab)', async () => {
		const renderer = await render(
			<MapSheetPortalProvider>
				<View testID="me-screen">
					<MapSheet visible coversTabs={false} onClose={jest.fn()} />
				</View>
				<MapSheetHost />
			</MapSheetPortalProvider>,
		)

		const [screen] = byId(renderer, 'me-screen')
		const inScreen = screen.findAll((node) => node.props.testID === 'map-sheet')
		expect(inScreen.filter((node) => typeof node.type === 'string')).toHaveLength(1)
		expect(byId(renderer, 'map-sheet-portal')).toHaveLength(0)
	})

	it('sends a SOS held 3 s, its veil drawn over the sheet', async () => {
		const raise = jest.fn(async () => 'sent' as const)
		function WithSos() {
			const hold = useSosHold(raise)
			return (
				<Tabs
					open
					screen={
						<SosButton onPressIn={hold.press} onPressOut={hold.release} onMeasure={hold.measure} />
					}
					veil={<SosOverlay phase={hold.phase} buttonFrame={hold.buttonFrame} />}
				/>
			)
		}
		const renderer = await render(<WithSos />)

		const sos = renderer.root.findByType(SosButton).findByProps({ testID: 'sos-button' })
		await act(async () => sos.props.onPressIn())
		const order = renderer.root.findAll(() => true)
		const sheetAt = order.indexOf(byId(renderer, 'map-sheet')[0])
		const veilAt = order.indexOf(renderer.root.findByType(SosOverlay))
		expect(sheetAt).toBeGreaterThan(-1)
		expect(veilAt).toBeGreaterThan(sheetAt)

		await act(async () => {
			jest.advanceTimersByTime(SOS_HOLD_MS)
		})
		expect(raise).toHaveBeenCalledTimes(1)
	})
})

describe('a map sheet drawn from the host keeps its screen', () => {
	function fakeNavigation() {
		const listeners: Record<string, (() => void)[]> = { focus: [], blur: [] }
		let focused = true
		return {
			isFocused: () => focused,
			addListener: (event: 'focus' | 'blur', listener: () => void) => {
				listeners[event].push(listener)
				return () => {}
			},
			emit: (event: 'focus' | 'blur') => {
				focused = event === 'focus'
				for (const listener of listeners[event]) listener()
			},
		}
	}

	function ReadsNavigation({ seen }: { seen: { current: unknown } }) {
		seen.current = useContext(NavigationContext)
		return null
	}

	it('reads the screen navigation, and hides while another tab is on screen', async () => {
		const navigation = fakeNavigation()
		const seen = createRef<unknown>() as { current: unknown }
		const renderer = await render(
			<MapSheetPortalProvider>
				<NavigationContext.Provider value={navigation as never}>
					<MapSheet visible onClose={jest.fn()}>
						<ReadsNavigation seen={seen} />
					</MapSheet>
				</NavigationContext.Provider>
				<MapSheetHost />
			</MapSheetPortalProvider>,
		)
		expect(seen.current).toBe(navigation)

		const wrapper = () => StyleSheet.flatten(byId(renderer, 'map-sheet-portal')[0].props.style)
		expect(wrapper().display).toBeUndefined()

		await act(async () => navigation.emit('blur'))
		expect(wrapper().display).toBe('none')

		await act(async () => navigation.emit('focus'))
		expect(wrapper().display).toBeUndefined()
	})
})

describe('the « Ajouter un POI » reticle over the tabs', () => {
	it('sits in the part of the map left visible above the sheet', async () => {
		const reticles: { x: number; y: number }[] = []
		function Probe() {
			const aim = usePoiAim({
				mapRef: { current: null },
				aimedCenterRef: { current: { lat: 0, lon: 0 } },
				visibleTop: 0,
			})
			reticles.push(aim.reticle)
			return (
				<View testID="probe" onLayout={aim.onRootLayout}>
					<View testID="probe-map" onLayout={aim.onMapLayout} />
					<View
						testID="probe-sheet"
						onLayout={(e) => aim.onSheetHeight(e.nativeEvent.layout.height)}
					/>
				</View>
			)
		}
		const renderer = await render(
			<MapSheetPortalProvider>
				<Probe />
				<UnderMapSheet state={ON_MAP}>
					<View />
				</UnderMapSheet>
			</MapSheetPortalProvider>,
		)
		const layout = (testID: string, box: { y: number; height: number }) =>
			act(() => {
				byId(renderer, testID)[0].props.onLayout({
					nativeEvent: { layout: { x: 0, width: 390, ...box } },
				})
			})
		// The map fills the screen; under it, 120 px of banners and tabs; a 300 px sheet over both.
		await layout('probe', { y: 0, height: 800 })
		await layout('probe-map', { y: 0, height: 800 })
		await layout('under-map-sheet', { y: 800, height: 120 })
		await layout('probe-sheet', { y: 0, height: 300 })

		expect(reticles.at(-1)).toEqual(
			reticlePoint({ width: 390, height: 800, visibleTop: 0, sheetHeight: 180 }),
		)
	})
})
