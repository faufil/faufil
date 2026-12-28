import { Platform } from 'react-native'

// A fake Firebase: Play services status, a token, and the listeners the provider registers.
const mockFirebase = {
	playServicesAvailable: true,
	token: 'fcm-token-1',
	onTokenRefresh: undefined as ((token: string) => void) | undefined,
	onMessage: undefined as ((message: { data?: Record<string, string> }) => void) | undefined,
	backgroundHandler: undefined as ((message: unknown) => Promise<void>) | undefined,
	getTokenCalls: 0,
}

jest.mock('@react-native-firebase/app', () => ({
	getUtils: () => ({
		getPlayServicesStatus: async () => ({ isAvailable: mockFirebase.playServicesAvailable }),
	}),
}))

jest.mock('@react-native-firebase/messaging', () => ({
	getMessaging: () => ({}),
	getToken: async () => {
		mockFirebase.getTokenCalls += 1
		return mockFirebase.token
	},
	onTokenRefresh: (_: unknown, listener: (token: string) => void) => {
		mockFirebase.onTokenRefresh = listener
		return () => {}
	},
	onMessage: (_: unknown, listener: (message: { data?: Record<string, string> }) => void) => {
		mockFirebase.onMessage = listener
		return () => {}
	},
	setBackgroundMessageHandler: (_: unknown, handler: (message: unknown) => Promise<void>) => {
		mockFirebase.backgroundHandler = handler
	},
}))

const mockDisplayed: Array<{ id?: string; title: string; family: string }> = []
jest.mock('./index', () => ({
	displayFamilyNotification: async (content: { id?: string; title: string; family: string }) => {
		mockDisplayed.push(content)
	},
	ensureFamilyNotificationChannels: async () => {},
}))
jest.mock('../language', () => ({ loadStoredLanguage: async () => 'fr' }))

import { resetPushMessageDedupForTests } from './push-message'
import type { PushProviderHandlers } from './push-provider'

const payload = {
	code: 'ALERT_RAISED',
	operationId: 'op-1',
	logEntryId: 'log-1',
	level: '4',
	target: 'Alerts',
	renderMode: 'critical',
	collapseKey: 'alert-a1',
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

// The provider keeps the Play services answer for the app session: a fresh module per test.
function loadFcm(): typeof import('./fcm') {
	let fcm: typeof import('./fcm') | undefined
	jest.isolateModules(() => {
		fcm = require('./fcm')
	})
	return fcm as typeof import('./fcm')
}

function recordingHandlers() {
	const addresses: string[] = []
	const messages: string[] = []
	const handlers: PushProviderHandlers = {
		onAddress: (address) => addresses.push(address),
		onAddressRevoked: () => {},
		onMessage: (raw) => messages.push(raw),
	}
	return { handlers, addresses, messages }
}

const originalOS = Platform.OS
beforeEach(() => {
	Platform.OS = 'android'
	mockFirebase.playServicesAvailable = true
	mockFirebase.token = 'fcm-token-1'
	mockFirebase.onTokenRefresh = undefined
	mockFirebase.onMessage = undefined
	mockFirebase.backgroundHandler = undefined
	mockFirebase.getTokenCalls = 0
	mockDisplayed.length = 0
	resetPushMessageDedupForTests()
})
afterAll(() => {
	Platform.OS = originalOS
})

describe('fcmProvider', () => {
	it('registers the token at start, then each renewed token', async () => {
		const { fcmProvider } = loadFcm()
		const { handlers, addresses } = recordingHandlers()
		expect(fcmProvider.channel).toBe('fcm')
		expect(fcmProvider.isAvailable()).toBe(true)

		fcmProvider.start(handlers)
		await tick()
		mockFirebase.onTokenRefresh?.('fcm-token-2')

		expect(addresses).toEqual(['fcm-token-1', 'fcm-token-2'])
	})

	it('hands a foreground message to the orchestrator as the raw payload JSON', async () => {
		const { fcmProvider } = loadFcm()
		const { handlers, messages } = recordingHandlers()
		fcmProvider.start(handlers)
		await tick()

		mockFirebase.onMessage?.({ data: { payload: JSON.stringify(payload) } })
		mockFirebase.onMessage?.({ data: { other: 'x' } })

		expect(messages).toEqual([JSON.stringify(payload)])
	})

	it('without Google services: unavailable once known, and never asks for a token', async () => {
		mockFirebase.playServicesAvailable = false
		const { fcmProvider } = loadFcm()
		const { handlers, addresses } = recordingHandlers()

		fcmProvider.start(handlers)
		await tick()

		expect(addresses).toEqual([])
		expect(mockFirebase.getTokenCalls).toBe(0)
		expect(fcmProvider.isAvailable()).toBe(false)
	})

	it('is never available on iOS, which uses APNs', () => {
		Platform.OS = 'ios'
		const { fcmProvider, registerFcmBackgroundHandler } = loadFcm()
		expect(fcmProvider.isAvailable()).toBe(false)
		registerFcmBackgroundHandler()
		expect(mockFirebase.backgroundHandler).toBeUndefined()
	})
})

describe('FCM background handler', () => {
	it('shows the categorical notification under its collapse key, once', async () => {
		const { registerFcmBackgroundHandler } = loadFcm()
		registerFcmBackgroundHandler()
		const message = { data: { payload: JSON.stringify(payload) } }

		await mockFirebase.backgroundHandler?.(message)
		await mockFirebase.backgroundHandler?.(message)

		expect(mockDisplayed).toEqual([
			expect.objectContaining({
				id: 'alert-a1',
				title: 'Alerte',
				family: 'urgent',
				badge: { clock: true },
			}),
		])
	})

	it('ignores a message that carries no payload', async () => {
		const { registerFcmBackgroundHandler } = loadFcm()
		registerFcmBackgroundHandler()
		await mockFirebase.backgroundHandler?.({ data: {} })
		expect(mockDisplayed).toEqual([])
	})
})
