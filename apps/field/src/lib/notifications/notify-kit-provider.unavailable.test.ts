const mockCreateChannel = jest.fn()
const mockRequestPermission = jest.fn()
const mockDisplayNotification = jest.fn()
const mockCancelNotification = jest.fn()
const mockGetInitialNotification = jest.fn()
const mockOnForegroundEvent = jest.fn()
const mockOnBackgroundEvent = jest.fn()
const mockGetNotificationSettings = jest.fn()

jest.mock('react-native-notify-kit', () => ({
	__esModule: true,
	default: {
		onBackgroundEvent: (...args: unknown[]) => mockOnBackgroundEvent(...args),
		createChannel: (...args: unknown[]) => mockCreateChannel(...args),
		requestPermission: (...args: unknown[]) => mockRequestPermission(...args),
		displayNotification: (...args: unknown[]) => mockDisplayNotification(...args),
		cancelNotification: (...args: unknown[]) => mockCancelNotification(...args),
		getInitialNotification: (...args: unknown[]) => mockGetInitialNotification(...args),
		onForegroundEvent: (...args: unknown[]) => mockOnForegroundEvent(...args),
		getNotificationSettings: (...args: unknown[]) => mockGetNotificationSettings(...args),
	},
	AndroidImportance: { HIGH: 4, LOW: 2 },
	AuthorizationStatus: { NOT_DETERMINED: -1, DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2 },
	EventType: { UNKNOWN: -1, DISMISSED: 0, PRESS: 1, ACTION_PRESS: 2, DELIVERED: 3 },
}))

import { notifyKitProvider } from './notify-kit-provider'

// react-native-notify-kit defers resolving its TurboModule until the
// first call that needs it, so a missing native module (autolinking cache
// stale, module not rebuilt) throws from inside these `notifyKit.*` calls
// rather than at import time — `registerBackgroundHandler` runs at module
// scope in index.js, before the app is mounted, so this must never throw.
// Split out of notify-kit-provider.test.ts: a distinct concern (degrading a
// throwing native module) from the delegation behavior tested there.
describe('notifyKitProvider when the native module is unavailable', () => {
	let warn: jest.SpiedFunction<typeof console.warn>

	beforeEach(() => {
		jest.clearAllMocks()
		warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
	})

	afterEach(() => {
		warn.mockRestore()
	})

	it('registerBackgroundHandler does not throw', () => {
		mockOnBackgroundEvent.mockImplementationOnce(() => {
			throw new Error('NotifeeApiModule could not be found')
		})

		expect(() => notifyKitProvider.registerBackgroundHandler()).not.toThrow()
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining('registerBackgroundHandler'),
			expect.anything(),
		)
	})

	it('ensureChannel resolves instead of rejecting', async () => {
		mockCreateChannel.mockRejectedValueOnce(new Error('native module unavailable'))

		await expect(
			notifyKitProvider.ensureChannel({ id: 'messages', name: 'Messages' }),
		).resolves.toBeUndefined()
	})

	it('requestPermission resolves instead of rejecting', async () => {
		mockRequestPermission.mockRejectedValueOnce(new Error('native module unavailable'))

		await expect(notifyKitProvider.requestPermission()).resolves.toBeUndefined()
	})

	it('getPermissionStatus falls back to not-determined instead of rejecting', async () => {
		mockGetNotificationSettings.mockRejectedValueOnce(new Error('native module unavailable'))

		await expect(notifyKitProvider.getPermissionStatus()).resolves.toBe('not-determined')
	})

	it('displayNotification resolves instead of rejecting', async () => {
		mockDisplayNotification.mockRejectedValueOnce(new Error('native module unavailable'))

		await expect(
			notifyKitProvider.displayNotification({
				title: 't',
				body: 'b',
				channelId: 'messages',
				family: 'message',
			}),
		).resolves.toBeUndefined()
	})

	it('displayOngoingNotification resolves to false instead of rejecting', async () => {
		mockDisplayNotification.mockRejectedValueOnce(new Error('native module unavailable'))

		await expect(
			notifyKitProvider.displayOngoingNotification({
				id: 'mission-status',
				title: 't',
				body: 'b',
				channelId: 'mission',
			}),
		).resolves.toBe(false)
	})

	it('cancelNotification resolves to false instead of rejecting', async () => {
		mockCancelNotification.mockRejectedValueOnce(new Error('native module unavailable'))

		await expect(notifyKitProvider.cancelNotification('mission-status')).resolves.toBe(false)
	})

	it('getInitialNotificationData resolves to undefined instead of rejecting', async () => {
		mockGetInitialNotification.mockRejectedValueOnce(new Error('native module unavailable'))

		await expect(
			notifyKitProvider.getInitialNotificationData('navigation'),
		).resolves.toBeUndefined()
	})

	it('onNotificationPress returns a no-op unsubscribe instead of throwing', () => {
		mockOnForegroundEvent.mockImplementationOnce(() => {
			throw new Error('native module unavailable')
		})

		let unsubscribe: (() => void) | undefined
		expect(() => {
			unsubscribe = notifyKitProvider.onNotificationPress(jest.fn())
		}).not.toThrow()
		expect(() => unsubscribe?.()).not.toThrow()
	})
})
