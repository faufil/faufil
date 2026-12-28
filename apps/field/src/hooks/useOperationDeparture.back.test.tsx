// Android back inside an Operation, with a real NavigationContainer. `Main` is
// the only screen of the stack (entered by `replace`, or straight away on resume), so
// React Navigation has nothing to go back to: the press used to go
// unhandled and Android closed the app.
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { NavigationContainer } from '@react-navigation/native'
import {
	type NativeStackScreenProps,
	createNativeStackNavigator,
} from '@react-navigation/native-stack'
import { useState } from 'react'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { MainTabParamList, RootStackParamList } from '../navigation'
import { installFakeBackHandler } from '../test-utils/fake-back-handler'
import { useBackPress } from './useBackPress'
import type { FieldOutboxApi } from './useFieldOutbox'
import { useOperationDeparture } from './useOperationDeparture'

const mockStopPositionTracking = jest.fn().mockResolvedValue(undefined)
jest.mock('../lib/stop-tracking', () => ({
	stopPositionTracking: (...args: unknown[]) => mockStopPositionTracking(...args),
}))
jest.mock('./useNotificationNavigation', () => ({
	useNotificationNavigation: () => ({ target: null, logEntryId: null, clear: () => undefined }),
}))

const mockOutboxSubmit = jest.fn().mockResolvedValue({ kind: 'sent' })
const outbox = { submit: mockOutboxSubmit, entries: [] } as unknown as FieldOutboxApi

const Stack = createNativeStackNavigator<RootStackParamList>()
const Tab = createBottomTabNavigator<MainTabParamList>()

let departure: ReturnType<typeof useOperationDeparture>
// Something open on the Map tab (a sheet, the search, an Alerte detail all use `useBackPress`).
let openOnFirstRender = false
let openThing: () => void = () => undefined
function ThingOnMap() {
	const [open, setOpen] = useState(openOnFirstRender)
	openThing = () => setOpen(true)
	useBackPress(open, () => setOpen(false))
	return open ? <Text>open-thing</Text> : null
}
let mounted: TestRenderer.ReactTestRenderer | null = null

function Main({ navigation }: NativeStackScreenProps<RootStackParamList, 'Main'>) {
	departure = useOperationDeparture({
		operationId: 'op-1',
		navigation,
		hasActiveAssignment: true,
		statuses: [{ id: 'status-unavailable', code: 'unavailable' }],
		cutEmissionNow: jest.fn(),
		outbox,
		ensureStatusList: () => Promise.resolve([{ id: 'status-unavailable', code: 'unavailable' }]),
	})
	return (
		<>
			<Tab.Navigator
				backBehavior="none"
				screenListeners={{
					state: (e) => {
						const state = e.data.state
						departure.recordTabVisit(state.routes[state.index].name)
					},
				}}
				screenOptions={{ headerShown: false }}
			>
				<Tab.Screen name="Map">
					{({ navigation: tabNavigation }) => {
						departure.tabNavigationRef.current = tabNavigation
						return (
							<>
								<Text>map-tab</Text>
								<ThingOnMap />
							</>
						)
					}}
				</Tab.Screen>
				<Tab.Screen name="Messages">{() => <Text>messages-tab</Text>}</Tab.Screen>
			</Tab.Navigator>
			{departure.leaveConfirmOpen ? <Text>leave-confirm</Text> : null}
		</>
	)
}

function Picker({ navigation }: NativeStackScreenProps<RootStackParamList, 'OperationPicker'>) {
	return (
		<Text onPress={() => navigation.replace('Main', { operationId: 'op-1' })}>picker-screen</Text>
	)
}

async function renderApp(initialRouteName: 'OperationPicker' | 'Main') {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<NavigationContainer>
				<Stack.Navigator initialRouteName={initialRouteName} screenOptions={{ headerShown: false }}>
					<Stack.Screen name="OperationPicker" component={Picker} />
					<Stack.Screen
						name="Main"
						component={Main}
						initialParams={initialRouteName === 'Main' ? { operationId: 'op-1' } : undefined}
					/>
				</Stack.Navigator>
			</NavigationContainer>,
		)
	})
	mounted = renderer
	return renderer
}

function shows(renderer: TestRenderer.ReactTestRenderer, text: string): boolean {
	return renderer.root.findAll((node) => node.props.children === text).length > 0
}

async function enterByReplace() {
	const renderer = await renderApp('OperationPicker')
	await act(async () => {
		renderer.root.findByProps({ children: 'picker-screen' }).props.onPress()
	})
	return renderer
}

async function goToMessages() {
	await act(async () => {
		departure.tabNavigationRef.current?.navigate('Messages')
	})
}

beforeEach(() => {
	jest.clearAllMocks()
	openOnFirstRender = false
})

afterEach(async () => {
	await act(async () => {
		mounted?.unmount()
	})
	mounted = null
	jest.restoreAllMocks()
})

describe.each([
	['entered from the list', enterByReplace],
	['resumed on launch', () => renderApp('Main')],
])('Android back in an Operation, %s', (_label, start) => {
	it('goes back to the previous tab', async () => {
		const { pressBack } = installFakeBackHandler()
		await start()
		await goToMessages()

		let handled = false
		await act(async () => {
			handled = pressBack()
		})

		expect(handled).toBe(true)
		const tabState = departure.tabNavigationRef.current?.getState()
		expect(tabState?.routes[tabState.index].name).toBe('Map')
		expect(mockStopPositionTracking).not.toHaveBeenCalled()
	})

	it('asks before leaving on the first tab, and keeps tracking until confirmed', async () => {
		const { pressBack } = installFakeBackHandler()
		const renderer = await start()

		let handled = false
		await act(async () => {
			handled = pressBack()
		})

		expect(handled).toBe(true)
		expect(shows(renderer, 'leave-confirm')).toBe(true)
		expect(shows(renderer, 'map-tab')).toBe(true)
		expect(mockStopPositionTracking).not.toHaveBeenCalled()
		expect(mockOutboxSubmit).not.toHaveBeenCalled()
	})

	it('cancelling the confirmation changes nothing', async () => {
		const { pressBack } = installFakeBackHandler()
		const renderer = await start()
		await act(async () => {
			pressBack()
		})

		await act(async () => {
			departure.closeLeaveConfirm()
		})

		expect(shows(renderer, 'leave-confirm')).toBe(false)
		expect(shows(renderer, 'map-tab')).toBe(true)
		expect(mockStopPositionTracking).not.toHaveBeenCalled()
	})

	it('confirming leaves like « Sortir de l’opération »', async () => {
		const { pressBack } = installFakeBackHandler()
		const renderer = await start()
		await act(async () => {
			pressBack()
		})

		await act(async () => {
			await departure.handleLeaveOperation()
		})

		expect(mockStopPositionTracking).toHaveBeenCalledWith('leave-operation')
		expect(mockOutboxSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ kind: 'asset-set-status', statusId: 'status-unavailable' }),
		)
		expect(shows(renderer, 'picker-screen')).toBe(true)
	})

	it.each([
		['opened after entering', false],
		['already open on the first render', true],
	])('closes only what is open on the tab (%s)', async (_case, firstRender) => {
		openOnFirstRender = firstRender
		const { pressBack } = installFakeBackHandler()
		const renderer = await start()
		if (!firstRender) await act(async () => openThing())
		expect(shows(renderer, 'open-thing')).toBe(true)

		await act(async () => {
			pressBack()
		})

		expect(shows(renderer, 'open-thing')).toBe(false)
		expect(shows(renderer, 'map-tab')).toBe(true)
		expect(shows(renderer, 'leave-confirm')).toBe(false)
	})
})
