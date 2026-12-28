import TestRenderer, { act } from 'react-test-renderer'

// A Sortie en solo already running at sign-in must not raise the system prompt for
// notifications: that prompt belongs after the app's own explanation.

jest.mock('react-i18next', () => {
	const t = (key: string) => key
	return { useTranslation: () => ({ t }) }
})

let mockStatus: 'granted' | 'denied' | 'not-determined' = 'not-determined'
const mockRequestPermission = jest.fn(async () => undefined)
jest.mock('../lib/notifications', () => ({
	notificationProvider: {
		getPermissionStatus: async () => mockStatus,
		requestPermission: () => mockRequestPermission(),
	},
}))
jest.mock('react-native-notify-kit', () => ({
	__esModule: true,
	default: { getNotificationSettings: async () => ({ android: { alarm: 1 } }) },
	AndroidNotificationSetting: { DISABLED: 0 },
}))
jest.mock('../lib/notifications/solo-alarm-channel', () => ({
	nativeAlarmChannelId: async () => null,
}))
const mockPlanReminders = jest.fn(async (_args: unknown) => undefined)
jest.mock('../lib/notifications/solo-reminder-plan', () => ({
	planReminders: (args: unknown) => mockPlanReminders(args),
}))
jest.mock('../lib/diagnostic-log', () => ({ logDiagnosticEvent: () => undefined }))

import { checkReminderPermissions } from '../lib/notifications/reminder-health'
import type { ReminderPlan } from '../lib/solo-outing-schedule'
import { useSoloReminders } from './useSoloReminders'

const PLAN = { reminderAt: new Date(Date.now() + 30 * 60_000) } as unknown as ReminderPlan

function Probe({ notificationsGranted }: { notificationsGranted: boolean }) {
	useSoloReminders({
		operationId: 'op',
		outingId: 'outing',
		plan: PLAN,
		endPending: false,
		notificationsGranted,
	})
	return null
}

const settle = () =>
	act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 0))
	})

let renderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	await act(async () => renderer?.unmount())
	renderer = null
	mockStatus = 'not-determined'
	mockRequestPermission.mockClear()
	mockPlanReminders.mockClear()
})

describe('useSoloReminders', () => {
	it('does not ask for notifications when a Sortie is already running at sign-in', async () => {
		await act(async () => {
			renderer = TestRenderer.create(<Probe notificationsGranted={false} />)
		})
		await settle()

		expect(mockRequestPermission).not.toHaveBeenCalled()
		expect(mockPlanReminders).toHaveBeenCalled()
	})

	it('plans the reminders again once the explanation screen got the permission', async () => {
		await act(async () => {
			renderer = TestRenderer.create(<Probe notificationsGranted={false} />)
		})
		await settle()
		const before = mockPlanReminders.mock.calls.length

		mockStatus = 'granted'
		await act(async () => renderer?.update(<Probe notificationsGranted />))
		await settle()

		expect(mockRequestPermission).not.toHaveBeenCalled()
		expect(mockPlanReminders.mock.calls.length).toBeGreaterThan(before)
	})
})

describe('checkReminderPermissions', () => {
	it('asks while undecided on a gesture of the user, such as opening the start sheet', async () => {
		await checkReminderPermissions(true)
		expect(mockRequestPermission).toHaveBeenCalledTimes(1)
	})

	it('only reads otherwise', async () => {
		await expect(checkReminderPermissions(false)).resolves.toEqual({
			notificationsDenied: false,
			exactAlarmMissing: false,
		})
		expect(mockRequestPermission).not.toHaveBeenCalled()
	})
})
