import { createI18nInstance } from '@faufil/i18n'
import { NavigationContext } from '@react-navigation/native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactElement } from 'react'
import { useRef } from 'react'
import { I18nextProvider } from 'react-i18next'
import { BackHandler, Modal, ScrollView, TouchableOpacity, Vibration } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import { SOS_HOLD_MS, useSosHold } from '../hooks/useSosHold'
import { focusElement, rememberSheetOrigin } from '../lib/accessibility-focus'
import { useMapSheetOpen } from '../lib/map-sheet-presence'
import { AssetDetailSheet } from './AssetDetailSheet'
import { DeletePoiConfirmSheet } from './DeletePoiConfirmSheet'
import { MapSheet } from './MapSheet'
import { PoiDestinationSheet } from './PoiDestinationSheet'
import { SosButton } from './SosButton'
import { SosOverlay } from './SosOverlay'
import { Text } from './Text'
import { ZoneDetailsSheet } from './ZoneDetailsSheet'

jest.mock('./PoiTourActions', () => ({ PoiTourActions: () => null }))
jest.mock('../lib/accessibility-focus', () => {
	const actual = jest.requireActual('../lib/accessibility-focus')
	return { ...actual, focusElement: jest.fn() }
})

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	jest.useFakeTimers()
	jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {})
	jest.mocked(focusElement).mockClear()
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
afterEach(async () => {
	if (activeRenderer) await act(() => activeRenderer?.unmount())
	activeRenderer = null
	jest.useRealTimers()
	jest.restoreAllMocks()
})

const outbox = {
	entries: [],
	submit: jest.fn(async () => ({ kind: 'sent' })),
} as unknown as FieldOutboxApi

const POI = {
	id: 'poi-1',
	name: 'Colis 1',
	icon: 'Package' as const,
	color: '#f4a437',
	lat: 45.75,
	lon: 4.85,
	address: '12 rue Vendôme, Lyon',
	typeName: 'Colis',
}
const TRIP = { id: 'a-1', acknowledgedAt: new Date().toISOString(), arrivedAt: null }

function poiSheet(props: Partial<Parameters<typeof PoiDestinationSheet>[0]> = {}) {
	return (
		<PoiDestinationSheet
			visible
			operationId="op-1"
			poi={POI}
			selfReading={null}
			assignment={TRIP}
			selfAssign={null}
			canUnassign
			canModify
			onEdit={jest.fn()}
			onDelete={jest.fn()}
			currentTrip={{ poiName: 'Colis 1', status: 'En route · 1,2 km · 4 min' }}
			onNavigate={jest.fn()}
			onClose={jest.fn()}
			outbox={outbox}
			{...props}
		/>
	)
}

// Every sheet the map shows, in each of its states.
const MAP_SHEETS: [string, () => ReactElement][] = [
	['the trip', () => poiSheet()],
	[
		'another POI',
		() =>
			poiSheet({
				poi: { ...POI, id: 'poi-2', name: 'Poste de secours' },
				assignment: null,
				selfAssign: { assetId: 'asset-1' },
			}),
	],
	[
		'a Moyen',
		() => (
			<AssetDetailSheet
				visible
				asset={{
					name: 'Équipe Rhône',
					status: { label: 'Disponible', code: 'available', color: '#e0a800' },
					crew: [{ userName: 'Léa M.', userImage: null }],
					lastCapturedAt: new Date(),
					lat: 45.75,
					lon: 4.85,
				}}
				selfReading={null}
				onClose={jest.fn()}
			/>
		),
	],
	[
		'a Zone',
		() => (
			<ZoneDetailsSheet
				visible
				zone={{ id: 'z-1', name: 'Berges inondées', type: 'interdite', status: 'actif' }}
				zoneType={{ name: 'Inondation', strokeColor: '#b3000d' }}
				onClose={jest.fn()}
			/>
		),
	],
	[
		'the deletion confirmation',
		() => (
			<DeletePoiConfirmSheet
				poi={{ name: 'Colis 1' }}
				isPending={false}
				feedbackKey={null}
				onConfirm={jest.fn()}
				onCancel={jest.fn()}
			/>
		),
	],
]

// The SOS and its overlay wired as MainTabs wires them, beside a map sheet.
function WithSos({ raise, sheet }: { raise: () => Promise<'sent'>; sheet: ReactElement }) {
	const hold = useSosHold(raise)
	return (
		<>
			<SosButton onPressIn={hold.press} onPressOut={hold.release} onMeasure={hold.measure} />
			{sheet}
			<SosOverlay phase={hold.phase} buttonFrame={hold.buttonFrame} />
		</>
	)
}

async function render(element: ReactElement, navigation?: { isFocused: () => boolean }) {
	const queryClient = new QueryClient()
	const wrapped = (
		<I18nextProvider i18n={i18n}>
			<QueryClientProvider client={queryClient}>
				{navigation ? (
					<NavigationContext.Provider value={navigation as never}>
						{element}
					</NavigationContext.Provider>
				) : (
					element
				)}
			</QueryClientProvider>
		</I18nextProvider>
	)
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(wrapped)
	})
	activeRenderer = renderer
	return renderer
}

describe('map sheets leave the SOS usable', () => {
	it.each(MAP_SHEETS)('sends a SOS held 3 s with %s open', async (_name, sheet) => {
		const raise = jest.fn(async () => 'sent' as const)
		const renderer = await render(<WithSos raise={raise} sheet={sheet()} />)

		// The sheet is on screen, and it is no window of its own: nothing covers the map.
		expect(renderer.root.findAllByProps({ testID: 'map-sheet' }).length).toBeGreaterThan(0)
		expect(renderer.root.findAllByType(Modal)).toHaveLength(0)

		const sos = renderer.root.findByType(SosButton).findByProps({ testID: 'sos-button' })
		await act(async () => sos.props.onPressIn())
		await act(async () => {
			jest.advanceTimersByTime(SOS_HOLD_MS)
		})

		expect(raise).toHaveBeenCalledTimes(1)
	})
})

describe('MapSheet and Android Back', () => {
	function captureBackHandler() {
		const handlers: (() => boolean)[] = []
		jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
			handlers.push(handler as () => boolean)
			return { remove: jest.fn() }
		})
		return () => handlers.at(-1)?.() ?? false
	}

	it('closes the sheet and stops there, so the screen is not left', async () => {
		const pressBack = captureBackHandler()
		const onClose = jest.fn()
		await render(<MapSheet visible onClose={onClose} />, { isFocused: () => true })

		expect(pressBack()).toBe(true)
		expect(onClose).toHaveBeenCalledTimes(1)
	})

	it('lets Back through while another tab is on screen', async () => {
		const pressBack = captureBackHandler()
		const onClose = jest.fn()
		await render(<MapSheet visible onClose={onClose} />, { isFocused: () => false })

		expect(pressBack()).toBe(false)
		expect(onClose).not.toHaveBeenCalled()
	})

	it('listens for Back only while open', async () => {
		const spy = jest.spyOn(BackHandler, 'addEventListener')
		await render(<MapSheet visible={false} onClose={jest.fn()} />)

		expect(spy).not.toHaveBeenCalled()
	})
})

describe('MapSheet and the screen reader', () => {
	it('lands on the title when the sheet opens', async () => {
		const renderer = await render(poiSheet())
		await act(async () => {
			jest.advanceTimersByTime(300)
		})

		const title = renderer.root
			.findAllByType(Text)
			.find((node) => node.props.children === 'Colis 1')
		expect(title?.props.accessibilityRole).toBe('header')
		const focused = jest.mocked(focusElement).mock.calls.map(([ref]) => ref?.current)
		expect(focused).toHaveLength(1)
		expect(focused[0]).toBeTruthy()
	})

	it('goes back to the element the sheet was opened from when it closes', async () => {
		function Opener({ open }: { open: boolean }) {
			const origin = useRef<string>('destination card')
			if (open) rememberSheetOrigin(origin)
			return <MapSheet visible={open} onClose={jest.fn()} />
		}
		const renderer = await render(<Opener open={false} />)
		await act(async () => renderer.update(<Opener open />))
		jest.mocked(focusElement).mockClear()

		await act(async () => renderer.update(<Opener open={false} />))

		expect(jest.mocked(focusElement)).toHaveBeenCalledWith({ current: 'destination card' })
	})
})

describe('MapSheet covers the tabs', () => {
	function Probe({ visible, coversTabs }: { visible: boolean; coversTabs?: boolean }) {
		const open = useMapSheetOpen()
		return (
			<>
				<Text testID="probe">{open ? 'open' : 'closed'}</Text>
				<MapSheet visible={visible} onClose={jest.fn()} coversTabs={coversTabs} />
			</>
		)
	}
	const probe = (renderer: TestRenderer.ReactTestRenderer) =>
		renderer.root.findByProps({ testID: 'probe' }).props.children

	it('tells the tab bar to step aside while open, and to come back once closed', async () => {
		const renderer = await render(<Probe visible />)
		expect(probe(renderer)).toBe('open')

		await act(async () => renderer.update(<Probe visible={false} />))
		expect(probe(renderer)).toBe('closed')
	})

	it('leaves the tabs alone where they stay visible (« Moi » tab)', async () => {
		const renderer = await render(<Probe visible coversTabs={false} />)

		expect(probe(renderer)).toBe('closed')
	})
})

describe('MapSheet at a large text size', () => {
	it('keeps every button of the trip sheet inside the scrolling body', async () => {
		const renderer = await render(poiSheet())

		const body = renderer.root.findByType(ScrollView)
		const actions = ['Je suis arrivé', 'Naviguer', 'Annuler le trajet']
		for (const label of actions) {
			const inBody = body
				.findAllByType(TouchableOpacity)
				.some((node) => node.props.accessibilityLabel === label)
			expect(inBody).toBe(true)
		}
	})
})
