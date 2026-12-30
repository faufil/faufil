import { Platform } from 'react-native'

// The providers' side of a retry: what each `start()` reports, and that a new `start()` (or
// `stop()`) leaves no listener behind, so a push is handled once.
// `tokenResults` answers the next `getToken` calls in order (an Error rejects), then `token`.
const mockFirebase = {
	playServicesAvailable: true,
	playServicesReadErrors: 0,
	token: 'fcm-token-1',
	tokenResults: [] as Array<string | Error>,
	tokenListeners: new Set<(token: string) => void>(),
	messageListeners: new Set<(message: { data?: Record<string, string> }) => void>(),
}

jest.mock('@react-native-firebase/app', () => ({
	getUtils: () => ({
		getPlayServicesStatus: async () => {
			if (mockFirebase.playServicesReadErrors > 0) {
				mockFirebase.playServicesReadErrors -= 1
				throw new Error('status unreadable')
			}
			return { isAvailable: mockFirebase.playServicesAvailable }
		},
	}),
}))

jest.mock('@react-native-firebase/messaging', () => ({
	getMessaging: () => ({}),
	getToken: async () => {
		const next = mockFirebase.tokenResults.shift() ?? mockFirebase.token
		if (next instanceof Error) throw next
		return next
	},
	onTokenRefresh: (_: unknown, listener: (token: string) => void) => {
		mockFirebase.tokenListeners.add(listener)
		return () => mockFirebase.tokenListeners.delete(listener)
	},
	onMessage: (_: unknown, listener: (message: { data?: Record<string, string> }) => void) => {
		mockFirebase.messageListeners.add(listener)
		return () => mockFirebase.messageListeners.delete(listener)
	},
	setBackgroundMessageHandler: () => {},
}))
jest.mock('./index', () => ({
	displayFamilyNotification: async () => {},
	ensureFamilyNotificationChannels: async () => {},
}))
jest.mock('../language', () => ({ loadStoredLanguage: async () => 'fr' }))

import { createApnsProvider } from './apns'
import type { ApnsRegistrar } from './apns-native'
import { mockHandlers } from './push-provider.test-helpers'

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

function loadFcm(): typeof import('./fcm') {
	let fcm: typeof import('./fcm') | undefined
	jest.isolateModules(() => {
		fcm = require('./fcm')
	})
	return fcm as typeof import('./fcm')
}

const originalOS = Platform.OS
beforeEach(() => {
	Platform.OS = 'android'
	mockFirebase.playServicesAvailable = true
	mockFirebase.playServicesReadErrors = 0
	mockFirebase.tokenResults = []
	mockFirebase.tokenListeners.clear()
	mockFirebase.messageListeners.clear()
})
afterAll(() => {
	Platform.OS = originalOS
})

describe('fcmProvider across retries', () => {
	it('reports a refused token, and a new start asks again', async () => {
		mockFirebase.tokenResults = [new Error('FCM Registration failed!')]
		const { fcmProvider } = loadFcm()
		const h = mockHandlers()

		fcmProvider.start(h)
		await tick()
		expect(h.onError).toHaveBeenCalledWith(new Error('FCM Registration failed!'))
		expect(h.onAddress).not.toHaveBeenCalled()

		fcmProvider.start(h)
		await tick()
		expect(h.onAddress).toHaveBeenCalledWith('fcm-token-1')
	})

	it('without Google services: unavailable, no error, no token asked', async () => {
		mockFirebase.playServicesAvailable = false
		const { fcmProvider } = loadFcm()
		const h = mockHandlers()

		fcmProvider.start(h)
		await tick()
		expect(h.onUnavailable).toHaveBeenCalledTimes(1)
		expect(h.onError).not.toHaveBeenCalled()
		expect(mockFirebase.tokenListeners.size).toBe(0)
	})

	it('reads Google services again after a failed read, instead of taking them as missing', async () => {
		mockFirebase.playServicesReadErrors = 1
		const { fcmProvider } = loadFcm()
		const h = mockHandlers()

		fcmProvider.start(h)
		await tick()
		expect(h.onError).toHaveBeenCalledTimes(1)
		expect(h.onUnavailable).not.toHaveBeenCalled()
		expect(fcmProvider.isAvailable()).toBe(true)

		fcmProvider.start(h)
		await tick()
		expect(h.onAddress).toHaveBeenCalledWith('fcm-token-1')
	})

	it('keeps one listener of each kind after three starts, and none after stop', async () => {
		mockFirebase.tokenResults = [new Error('refused'), new Error('refused')]
		const { fcmProvider } = loadFcm()
		const h = mockHandlers()

		for (let i = 0; i < 3; i += 1) {
			fcmProvider.start(h)
			await tick()
		}
		expect(mockFirebase.tokenListeners.size).toBe(1)
		expect(mockFirebase.messageListeners.size).toBe(1)
		for (const listener of mockFirebase.messageListeners) {
			listener({ data: { payload: '{"code":"MESSAGE_SENT"}' } })
		}
		expect(h.onMessage).toHaveBeenCalledTimes(1)

		fcmProvider.stop()
		expect(mockFirebase.tokenListeners.size).toBe(0)
		expect(mockFirebase.messageListeners.size).toBe(0)
	})
})

describe('apnsProvider stop', () => {
	it('removes its listeners', () => {
		const listeners = new Set<unknown>()
		const listen = (listener: unknown) => {
			listeners.add(listener)
			return () => listeners.delete(listener)
		}
		const registrar: ApnsRegistrar = {
			requestToken: () => new Promise(() => {}),
			onToken: listen,
			onMessage: listen,
		}
		const provider = createApnsProvider(() => registrar)
		provider.start(mockHandlers())
		expect(listeners.size).toBe(2)

		provider.stop()
		expect(listeners.size).toBe(0)
	})
})
