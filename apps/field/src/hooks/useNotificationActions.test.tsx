import AsyncStorage from '@react-native-async-storage/async-storage'
import { Alert, AppState } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

const mockAcknowledge = jest.fn(async (_input: { id: string }) => ({ acknowledgedBy: 'u1' }))
const mockClient = {
	alert: { acknowledge: { mutate: (input: { id: string }) => mockAcknowledge(input) } },
}
const mockTrpc = {
	alert: {
		listForResponder: {
			queryOptions: (input: unknown) => ({ queryKey: ['alerts', input] }),
			queryKey: (input: unknown) => ['alerts', input],
		},
	},
	poiAssignment: {
		myCurrent: { queryOptions: (input: unknown) => ({ queryKey: ['mine', input] }) },
	},
}
const mockQueryClient = {
	fetchQuery: jest.fn(async () => null),
	invalidateQueries: jest.fn(async () => undefined),
}
const mockTranslate = (key: string) => key

jest.mock('@react-native-async-storage/async-storage', () => {
	let store: Record<string, string> = {}
	return {
		__esModule: true,
		default: {
			getItem: async (key: string) => store[key] ?? null,
			setItem: async (key: string, value: string) => {
				store[key] = value
			},
			removeItem: async (key: string) => {
				delete store[key]
			},
			clear: async () => {
				store = {}
			},
		},
	}
})
jest.mock('../lib/trpc', () => ({
	useTRPC: () => mockTrpc,
	useTRPCClient: () => mockClient,
}))
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => mockQueryClient }))
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: mockTranslate }) }))
jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({ session: { user: { id: 'u1' } } }),
}))
jest.mock('../lib/notifications/alert-follow-up', () => ({
	settleOwnAlertGesture: jest.fn(async () => undefined),
}))

import {
	IN_APP_ACTION_STORAGE_KEY,
	keepInAppAction,
	peekInAppAction,
	resetInAppActionsForTests,
} from '../lib/notifications/in-app-action'
import { useNotificationActions } from './useNotificationActions'

type Props = Parameters<typeof useNotificationActions>[0]

const navigate = jest.fn()
const replace = jest.fn()
const openAlert = jest.fn()
const submit = jest.fn(async () => undefined)

function Probe({ operationId }: { operationId: string }) {
	useNotificationActions({
		operationId,
		navigation: { replace } as unknown as Props['navigation'],
		tabNavigationRef: { current: { navigate } } as unknown as Props['tabNavigationRef'],
		openAlert,
		alerts: [],
		locateAsset: jest.fn(),
		outbox: { submit } as unknown as Props['outbox'],
	})
	return null
}

let mounted: TestRenderer.ReactTestRenderer | null = null

async function mount(operationId: string) {
	await act(async () => {
		mounted = TestRenderer.create(<Probe operationId={operationId} />)
	})
}

// Lets the hook's async peek, clear and gesture settle.
async function settle() {
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})
}

const acknowledgeOn = (operationId: string, notificationId: string) => ({
	action: 'acknowledge',
	notificationId,
	operationId,
	alertId: 'al1',
	logEntryId: 'le1',
})

let alertSpy: jest.SpyInstance
let appStateListeners: ((state: string) => void)[] = []

// The app comes back to the foreground: the hook looks at the kept press again.
async function backToForeground() {
	await act(async () => {
		for (const listener of appStateListeners) listener('active')
	})
	await settle()
}

beforeEach(async () => {
	jest.clearAllMocks()
	resetInAppActionsForTests()
	await AsyncStorage.clear()
	alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
	appStateListeners = []
	jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
		appStateListeners.push(listener as (state: string) => void)
		return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>
	})
})

afterEach(() => {
	act(() => mounted?.unmount())
	mounted = null
	jest.restoreAllMocks()
})

describe('useNotificationActions', () => {
	it('never acts in another Operation: it asks once, and Cancel drops the press', async () => {
		await keepInAppAction(acknowledgeOn('op-b', 'n1'))
		await mount('op-a')
		await settle()
		// A second wake-up does not ask again.
		await backToForeground()

		expect(mockAcknowledge).not.toHaveBeenCalled()
		expect(submit).not.toHaveBeenCalled()
		expect(alertSpy).toHaveBeenCalledTimes(1)
		expect(alertSpy.mock.calls[0]?.[0]).toBe('field.notifications.actions.otherOperation')

		const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[]
		await act(async () => {
			buttons.find(({ text }) => text === 'common.cancel')?.onPress?.()
		})
		await settle()
		expect(await AsyncStorage.getItem(IN_APP_ACTION_STORAGE_KEY)).toBeNull()
		expect(await peekInAppAction()).toBeNull()
	})

	it('offers to go to the Operation the notification names', async () => {
		await keepInAppAction(acknowledgeOn('op-b', 'n1'))
		await mount('op-a')
		await settle()
		const buttons = alertSpy.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[]
		buttons.find(({ text }) => text === 'field.notifications.actions.goToOperation')?.onPress?.()
		expect(replace).toHaveBeenCalledWith('Main', { operationId: 'op-b' })
		expect(mockAcknowledge).not.toHaveBeenCalled()
	})

	it('does a press kept before a cold start once, in its Operation', async () => {
		await AsyncStorage.setItem(
			IN_APP_ACTION_STORAGE_KEY,
			JSON.stringify({
				action: 'acknowledge',
				key: 'n1:acknowledge',
				at: Date.now(),
				operationId: 'op-a',
				alertId: 'al1',
				logEntryId: 'le1',
			}),
		)
		await mount('op-a')
		await settle()

		expect(mockAcknowledge).toHaveBeenCalledTimes(1)
		expect(mockAcknowledge).toHaveBeenCalledWith({ id: 'al1' })
		expect(openAlert).toHaveBeenCalledWith('le1')
		expect(navigate).toHaveBeenCalledWith('Alerts')
		expect(await AsyncStorage.getItem(IN_APP_ACTION_STORAGE_KEY)).toBeNull()

		// Back to the foreground: the press is used up.
		await backToForeground()
		expect(mockAcknowledge).toHaveBeenCalledTimes(1)
	})

	it('does a press made with the app open once', async () => {
		await mount('op-a')
		await settle()
		expect(mockAcknowledge).not.toHaveBeenCalled()

		await act(async () => {
			await keepInAppAction(acknowledgeOn('op-a', 'n2'))
		})
		await settle()
		// The same button reported a second time by the system, then a wake-up.
		await act(async () => {
			await keepInAppAction(acknowledgeOn('op-a', 'n2'))
		})
		await backToForeground()

		expect(mockAcknowledge).toHaveBeenCalledTimes(1)
		expect(alertSpy).not.toHaveBeenCalled()
	})
})
