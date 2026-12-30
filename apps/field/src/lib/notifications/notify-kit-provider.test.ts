const mockCreateChannel = jest.fn()
const mockRequestPermission = jest.fn()
const mockDisplayNotification = jest.fn()
const mockCancelNotification = jest.fn()
const mockGetInitialNotification = jest.fn()
const mockOnForegroundEvent = jest.fn()
const mockOnBackgroundEvent = jest.fn()
const mockGetNotificationSettings = jest.fn()
const mockGetChannel = jest.fn()
const mockSetCategories = jest.fn()
const mockCreateTrigger = jest.fn()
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
		getChannel: (...args: unknown[]) => mockGetChannel(...args),
		setNotificationCategories: (...args: unknown[]) => mockSetCategories(...args),
		getNotificationCategories: async () => [],
		createTriggerNotification: (...args: unknown[]) => mockCreateTrigger(...args),
	},
	AlarmType: { SET_EXACT_AND_ALLOW_WHILE_IDLE: 3 },
	TriggerType: { TIMESTAMP: 0 },
	AndroidCategory: { ALARM: 'alarm' },
	AndroidStyle: { BIGTEXT: 1 },
	AndroidVisibility: { PRIVATE: 0 },
	AndroidImportance: { HIGH: 4, LOW: 2 },
	AuthorizationStatus: { NOT_DETERMINED: -1, DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2 },
	EventType: { UNKNOWN: -1, DISMISSED: 0, PRESS: 1, ACTION_PRESS: 2, DELIVERED: 3 },
}))

import { notifyKitProvider } from './notify-kit-provider'

describe('notifyKitProvider', () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it('registers a background handler', () => {
		notifyKitProvider.registerBackgroundHandler()
		expect(mockOnBackgroundEvent).toHaveBeenCalledWith(expect.any(Function))
	})

	it('hands a button pressed in the background to the caller', async () => {
		const onAction = jest.fn(async () => undefined)
		notifyKitProvider.registerBackgroundHandler(onAction)
		await mockOnBackgroundEvent.mock.calls[0]?.[0]({
			type: 2,
			detail: { pressAction: { id: 'solo-check-in' }, notification: { data: { a: 'b' } } },
		})
		expect(onAction).toHaveBeenCalledWith({ a: 'b', action: 'solo-check-in' })
	})

	it('gives the button to iOS through a category', async () => {
		await notifyKitProvider.scheduleNotification({
			id: 'solo-alarm',
			title: 't',
			body: 'b',
			channelId: 'c',
			atMs: 1,
			action: { id: 'solo-check-in', title: 'Tout va bien' },
		})
		expect(mockSetCategories).toHaveBeenCalledWith([
			{
				id: 'solo-check-in',
				actions: [{ id: 'solo-check-in', title: 'Tout va bien', foreground: true }],
			},
		])
		expect(mockCreateTrigger.mock.calls[0]?.[0]).toMatchObject({
			ios: { categoryId: 'solo-check-in' },
		})
	})

	it('asks for the Critical Alerts authorization only when requested', async () => {
		await notifyKitProvider.requestPermission({ criticalAlert: true })
		expect(mockRequestPermission).toHaveBeenLastCalledWith({ criticalAlert: true })
		await notifyKitProvider.requestPermission()
		expect(mockRequestPermission).toHaveBeenLastCalledWith(undefined)
	})

	it('displays a critical notification as ordinary on an iOS build without the entitlement', async () => {
		await notifyKitProvider.displayNotification({
			title: 't',
			body: 'b',
			channelId: 'family-sos',
			family: 'sos',
		})
		expect(mockDisplayNotification.mock.calls[0]?.[0].ios).not.toHaveProperty('critical')
	})

	it('reads the Android critical state from access and channel', async () => {
		const { Platform, NativeModules } = jest.requireActual('react-native')
		const previous = Platform.OS
		Platform.OS = 'android'
		const isAccessGranted = jest.fn().mockResolvedValue(true)
		NativeModules.NavisDnd = { isAccessGranted }
		mockGetChannel.mockResolvedValue({ bypassDnd: true })
		expect(await notifyKitProvider.getCriticalAlertState()).toBe('granted')
		isAccessGranted.mockResolvedValueOnce(false)
		expect(await notifyKitProvider.getCriticalAlertState()).toBe('denied')
		mockGetChannel.mockRejectedValueOnce(new Error('no native module'))
		expect(await notifyKitProvider.getCriticalAlertState()).toBe('unavailable')
		mockGetChannel.mockReset()
		NativeModules.NavisDnd = undefined
		Platform.OS = previous
	})

	it('displays an ongoing notification with progress, chronometer and a stable id', async () => {
		await notifyKitProvider.displayOngoingNotification({
			id: 'mission-status',
			title: 'Cap Vert',
			body: 'En mouvement · 1,2 km · 68 %',
			channelId: 'mission',
			progress: { max: 100, current: 68 },
			timestampMs: 1_700_000_000_000,
			data: { target: 'Map' },
		})
		expect(mockDisplayNotification).toHaveBeenCalledWith({
			id: 'mission-status',
			title: 'Cap Vert',
			body: 'En mouvement · 1,2 km · 68 %',
			data: { target: 'Map' },
			ios: {
				foregroundPresentationOptions: {
					alert: false,
					badge: false,
					sound: false,
					banner: false,
					list: true,
				},
				interruptionLevel: 'passive',
			},
			android: {
				channelId: 'mission',
				smallIcon: 'ic_stat_faufil',
				ongoing: true,
				onlyAlertOnce: true,
				pressAction: { id: 'default' },
				progress: { max: 100, current: 68 },
				showChronometer: true,
				timestamp: 1_700_000_000_000,
			},
		})
	})

	it('omits the progress bar and chronometer when not provided', async () => {
		await notifyKitProvider.displayOngoingNotification({
			id: 'mission-status',
			title: 'Disponible',
			body: 'Suivi de position actif',
			channelId: 'mission',
			data: { target: 'Me' },
		})
		expect(mockDisplayNotification).toHaveBeenCalledWith({
			id: 'mission-status',
			title: 'Disponible',
			body: 'Suivi de position actif',
			data: { target: 'Me' },
			ios: {
				foregroundPresentationOptions: {
					alert: false,
					badge: false,
					sound: false,
					banner: false,
					list: true,
				},
				interruptionLevel: 'passive',
			},
			android: {
				channelId: 'mission',
				smallIcon: 'ic_stat_faufil',
				ongoing: true,
				onlyAlertOnce: true,
				pressAction: { id: 'default' },
			},
		})
	})

	// A message, an arrival or a push keeps its sound; only the banner gives way
	// to the app's own message (foreground-notice-kit.test.ts).
	it('keeps the sound on ordinary notifications', async () => {
		await notifyKitProvider.displayNotification({
			title: 'Nouveau message',
			body: 'Équipe Alpha',
			channelId: 'messages',
			data: { target: 'Messages' },
			family: 'message',
		})
		const options = mockDisplayNotification.mock.calls[0]?.[0].ios.foregroundPresentationOptions
		expect(options).toMatchObject({ sound: true, banner: false })
	})

	// Passive keeps the ongoing notification off the lock screen every minute;
	// it must never leak onto the piercing path, which relies on the `active` default.
	it('sets a passive interruption level only on the ongoing notification', async () => {
		await notifyKitProvider.displayOngoingNotification({
			id: 'mission-status',
			title: 'Cap Vert',
			body: 'Transmis 10:45',
			channelId: 'mission',
			data: { target: 'Map' },
		})
		expect(mockDisplayNotification).toHaveBeenCalledWith(
			expect.objectContaining({ ios: expect.objectContaining({ interruptionLevel: 'passive' }) }),
		)

		mockDisplayNotification.mockClear()

		await notifyKitProvider.displayNotification({
			title: 'Nouveau message',
			body: 'Équipe Alpha',
			channelId: 'messages',
			data: { target: 'Messages' },
			family: 'message',
		})
		expect(mockDisplayNotification).not.toHaveBeenCalledWith(
			expect.objectContaining({ ios: expect.objectContaining({ interruptionLevel: 'passive' }) }),
		)
	})

	// The disclosure's read-only check: never prompts, reports the OS decision.
	it.each([
		[1, 'granted'], // AUTHORIZED
		[2, 'granted'], // PROVISIONAL — iOS's quiet tier, nothing left to ask for
		[0, 'denied'], // DENIED
		[-1, 'not-determined'], // NOT_DETERMINED
	] as const)('maps authorizationStatus %i to %s', async (authorizationStatus, expected) => {
		mockGetNotificationSettings.mockResolvedValueOnce({ authorizationStatus })
		await expect(notifyKitProvider.getPermissionStatus()).resolves.toBe(expected)
		expect(mockRequestPermission).not.toHaveBeenCalled()
	})

	it('cancels a notification by id', async () => {
		await notifyKitProvider.cancelNotification('mission-status')
		expect(mockCancelNotification).toHaveBeenCalledWith('mission-status')
	})

	it('displays a notification with a default press action and the given channel/data', async () => {
		await notifyKitProvider.displayNotification({
			title: 'title',
			body: 'body',
			channelId: 'messages',
			data: { target: 'Messages' },
			family: 'message',
		})
		expect(mockDisplayNotification).toHaveBeenCalledWith({
			title: 'title',
			body: 'body',
			data: { target: 'Messages' },
			ios: expect.any(Object), // See foreground-notice-kit.test.ts
			android: expect.objectContaining({
				channelId: 'messages',
				smallIcon: 'ic_stat_faufil',
				pressAction: { id: 'default' },
			}),
		})
	})

	it("resolves the cold-launch notification's data, or undefined when there was none", async () => {
		mockGetInitialNotification.mockResolvedValueOnce(null)
		await expect(
			notifyKitProvider.getInitialNotificationData('navigation'),
		).resolves.toBeUndefined()

		mockGetInitialNotification.mockResolvedValueOnce({
			notification: { id: 'n1', data: { target: 'Me' } },
		})
		await expect(notifyKitProvider.getInitialNotificationData('navigation')).resolves.toEqual({
			target: 'Me',
		})
	})

	it('reports which button cold-launched the app', async () => {
		mockGetInitialNotification.mockResolvedValueOnce({
			notification: { id: 'n1', data: { target: 'Me' } },
			pressAction: { id: 'solo-check-in' },
		})
		await expect(notifyKitProvider.getInitialNotificationData('navigation')).resolves.toEqual({
			target: 'Me',
			action: 'solo-check-in',
		})
	})

	it("fires the press listener with the notification's data only for PRESS events", () => {
		let emit: (event: { type: number; detail: { notification?: unknown } }) => void = () => {}
		mockOnForegroundEvent.mockImplementation(
			(listener: (event: { type: number; detail: { notification?: unknown } }) => void) => {
				emit = listener
				return () => {}
			},
		)

		const listener = jest.fn()
		notifyKitProvider.onNotificationPress(listener)

		emit({ type: 0, detail: { notification: { id: 'n1', data: { target: 'Messages' } } } }) // DISMISSED
		expect(listener).not.toHaveBeenCalled()

		emit({ type: 1, detail: { notification: { id: 'n1', data: { target: 'Messages' } } } }) // PRESS
		expect(listener).toHaveBeenCalledWith({ target: 'Messages' })
	})
})
