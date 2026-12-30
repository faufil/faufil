const mockDisplayNotification = jest.fn()
const mockOnBackgroundEvent = jest.fn()
const mockOnForegroundEvent = jest.fn()
const mockSetCategories = jest.fn()
const mockCreateTrigger = jest.fn()
const mockGetCategories = jest.fn()

jest.mock('react-native-notify-kit', () => ({
	__esModule: true,
	default: {
		onBackgroundEvent: (...args: unknown[]) => mockOnBackgroundEvent(...args),
		onForegroundEvent: (...args: unknown[]) => mockOnForegroundEvent(...args),
		displayNotification: (...args: unknown[]) => mockDisplayNotification(...args),
		setNotificationCategories: (...args: unknown[]) => mockSetCategories(...args),
		getNotificationCategories: (...args: unknown[]) => mockGetCategories(...args),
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

import { Platform } from 'react-native'

import { NOTIFICATION_CATEGORIES } from '@faufil/domain'

import { buttonsOf } from './notification-buttons'
import { notifyKitProvider } from './notify-kit-provider'

const PUSH_CATEGORIES = Object.keys(NOTIFICATION_CATEGORIES)

const t = (key: string) => key
const solo = {
	id: 'solo-alarm',
	title: 't',
	body: 'b',
	channelId: 'c',
	atMs: 1,
	action: { id: 'solo-check-in', title: 'Tout va bien' },
}
const lastCategoryIds = () =>
	(mockSetCategories.mock.calls.at(-1)?.[0] as { id: string }[]).map(({ id }) => id)

describe('notification buttons through notify-kit', () => {
	const previous = Platform.OS
	beforeEach(() => {
		jest.clearAllMocks()
		Platform.OS = 'ios'
	})
	afterAll(() => {
		Platform.OS = previous
	})

	// `setNotificationCategories` replaces the whole list: neither may drop the other.
	it('keeps « Tout va bien » registered beside the push categories, whichever comes first', async () => {
		await notifyKitProvider.scheduleNotification(solo)
		await notifyKitProvider.registerCategories(t)
		expect(lastCategoryIds()).toEqual([...PUSH_CATEGORIES, 'solo-check-in'])
		await notifyKitProvider.scheduleNotification(solo)
		expect(lastCategoryIds()).toEqual([...PUSH_CATEGORIES, 'solo-check-in'])
		expect(mockCreateTrigger.mock.calls.at(-1)?.[0]).toMatchObject({
			ios: { categoryId: 'solo-check-in' },
			android: { actions: [{ pressAction: { id: 'solo-check-in', launchActivity: 'default' } }] },
		})
	})

	// iOS keeps the list across launches; a new process has not scheduled the Sortie yet.
	it('keeps the Sortie category registered before a restart, with its title', async () => {
		const continueCategory = {
			id: 'solo-check-in',
			actions: [{ id: 'solo-check-in', title: 'Continuer', foreground: true }],
		}
		mockGetCategories.mockResolvedValue([
			{ id: 'alert', actions: [{ id: 'acknowledge', title: 'old' }] },
			continueCategory,
		])
		let freshProvider: typeof notifyKitProvider | undefined
		jest.isolateModules(() => {
			freshProvider = require('./notify-kit-provider').notifyKitProvider
		})
		await freshProvider?.registerCategories(t)
		const registered = mockSetCategories.mock.calls.at(-1)?.[0] as { id: string }[]
		expect(registered.map(({ id }) => id)).toEqual([...PUSH_CATEGORIES, 'solo-check-in'])
		expect(registered.at(-1)).toEqual(continueCategory)
		mockGetCategories.mockReset()
	})

	it('registers the push categories when iOS cannot list the existing ones', async () => {
		mockGetCategories.mockRejectedValueOnce(new Error('no native module'))
		let freshProvider: typeof notifyKitProvider | undefined
		jest.isolateModules(() => {
			freshProvider = require('./notify-kit-provider').notifyKitProvider
		})
		await freshProvider?.registerCategories(t)
		expect(lastCategoryIds()).toEqual(PUSH_CATEGORIES)
	})

	it('opens the app for « Prendre en charge » on iPhone, and asks for the reply text', async () => {
		await notifyKitProvider.registerCategories(t)
		const categories = mockSetCategories.mock.calls.at(-1)?.[0] as {
			id: string
			actions: { id: string; foreground?: boolean; input?: object }[]
		}[]
		const actions = Object.fromEntries(categories.flatMap((c) => c.actions.map((a) => [a.id, a])))
		expect(actions.acknowledge?.foreground).toBe(true)
		expect(actions.arrived?.foreground).toBe(true)
		expect(actions.accept?.foreground).toBeUndefined()
		expect(actions.reply?.input).toMatchObject({ buttonText: 'field.notifications.actions.send' })
	})

	it('puts the buttons on an Android notification, the app-opening ones through the unlock', async () => {
		await notifyKitProvider.displayNotification({
			id: 'alert-a1',
			title: 'SOS',
			body: 'b',
			channelId: 'family-sos-plain',
			family: 'information',
			buttons: [
				...buttonsOf('alert', t),
				...buttonsOf('message', t),
				...buttonsOf('destination', t),
			],
			category: 'alert',
		})
		const shown = mockDisplayNotification.mock.calls[0]?.[0]
		expect(shown.ios.categoryId).toBe('alert')
		expect(shown.android.actions).toEqual([
			{
				title: 'field.notifications.actions.acknowledge',
				pressAction: { id: 'acknowledge', launchActivity: 'default' },
			},
			{
				title: 'field.notifications.actions.map',
				pressAction: { id: 'map', launchActivity: 'default' },
			},
			{
				title: 'field.notifications.actions.reply',
				pressAction: { id: 'reply' },
				input: {
					allowFreeFormInput: true,
					placeholder: 'field.notifications.actions.replyPlaceholder',
				},
			},
			{ title: 'field.notifications.actions.accept', pressAction: { id: 'accept' } },
			{
				title: 'field.notifications.actions.route',
				pressAction: { id: 'route', launchActivity: 'default' },
			},
		])
	})

	it('shows no button without any', async () => {
		await notifyKitProvider.displayNotification({
			title: 't',
			body: 'b',
			channelId: 'c',
			family: 'information',
		})
		const shown = mockDisplayNotification.mock.calls[0]?.[0]
		expect(shown.android).not.toHaveProperty('actions')
		expect(shown.ios).not.toHaveProperty('categoryId')
	})

	it('hands the typed reply and the notification pressed to the handler', async () => {
		const onAction = jest.fn(async () => undefined)
		notifyKitProvider.registerBackgroundHandler(onAction)
		await mockOnBackgroundEvent.mock.calls[0]?.[0]({
			type: 2,
			detail: {
				pressAction: { id: 'reply' },
				input: 'On arrive',
				notification: { id: 'n1', title: 'Coordination', data: { logEntryId: 'l1' } },
			},
		})
		expect(onAction).toHaveBeenCalledWith({
			logEntryId: 'l1',
			action: 'reply',
			input: 'On arrive',
			notificationId: 'n1',
			notificationTitle: 'Coordination',
		})
	})
})
