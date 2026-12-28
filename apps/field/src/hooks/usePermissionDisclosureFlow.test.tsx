import TestRenderer, { act } from 'react-test-renderer'

// Mirrors useResetPasswordDeepLink.test.tsx's own Probe-component pattern — this repo's
// tests never use @testing-library/react-native's renderHook.
let mockLocationAcknowledged = false
let mockNotificationsAcknowledged = false
let mockNotificationsStatus: 'granted' | 'denied' | 'unavailable' = 'denied'
const mockPersistDisclosureAcknowledged = jest.fn().mockResolvedValue(undefined)
const mockRequestNotificationPermission = jest.fn().mockResolvedValue(undefined)

jest.mock('../lib/disclosure-acknowledgement', () => ({
	loadDisclosureAcknowledged: (kind: 'location' | 'notifications') =>
		Promise.resolve(kind === 'location' ? mockLocationAcknowledged : mockNotificationsAcknowledged),
	persistDisclosureAcknowledged: (...args: unknown[]) => mockPersistDisclosureAcknowledged(...args),
}))

jest.mock('../lib/notifications', () => ({
	getNotificationPermissionStatus: () => Promise.resolve(mockNotificationsStatus),
	requestNotificationPermission: (...args: unknown[]) => mockRequestNotificationPermission(...args),
}))

import { usePermissionDisclosureFlow } from './usePermissionDisclosureFlow'

let hookResult: ReturnType<typeof usePermissionDisclosureFlow>

function Probe({ assignmentHeld }: { assignmentHeld: boolean }) {
	hookResult = usePermissionDisclosureFlow(assignmentHeld)
	return null
}

async function renderProbe(assignmentHeld: boolean) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(<Probe assignmentHeld={assignmentHeld} />)
	})
	return renderer
}

beforeEach(() => {
	jest.clearAllMocks()
	mockLocationAcknowledged = false
	mockNotificationsAcknowledged = false
	mockNotificationsStatus = 'denied'
})

describe('usePermissionDisclosureFlow (extracted from MainTabs.tsx)', () => {
	it('shows nothing while no Assignment is held, even with neither disclosure acknowledged', async () => {
		await renderProbe(false)
		expect(hookResult.activeDisclosure).toBeNull()
	})

	it('shows the location disclosure first once an Assignment is held', async () => {
		await renderProbe(true)
		expect(hookResult.activeDisclosure).toBe('location')
		expect(hookResult.locationAcknowledged).toBe(false)
	})

	it('acknowledging location persists it and moves on to the notifications disclosure', async () => {
		await renderProbe(true)

		await act(async () => {
			hookResult.acknowledgeLocation()
		})

		expect(mockPersistDisclosureAcknowledged).toHaveBeenCalledWith('location')
		expect(hookResult.locationAcknowledged).toBe(true)
		expect(hookResult.activeDisclosure).toBe('notifications')
	})

	it('skips the notifications disclosure when the OS permission is already granted', async () => {
		mockLocationAcknowledged = true
		mockNotificationsStatus = 'granted'
		await renderProbe(true)
		expect(hookResult.activeDisclosure).toBeNull()
	})

	it('acknowledging notifications persists it and requests the OS permission', async () => {
		mockLocationAcknowledged = true
		await renderProbe(true)
		expect(hookResult.activeDisclosure).toBe('notifications')

		await act(async () => {
			hookResult.acknowledgeNotifications()
		})

		expect(mockPersistDisclosureAcknowledged).toHaveBeenCalledWith('notifications')
		expect(mockRequestNotificationPermission).toHaveBeenCalledTimes(1)
		expect(hookResult.activeDisclosure).toBeNull()
	})

	// Push registers only once this turns true.
	it('reports the permission granted once the OS request is answered yes', async () => {
		mockLocationAcknowledged = true
		await renderProbe(true)
		expect(hookResult.notificationsGranted).toBe(false)

		mockNotificationsStatus = 'granted'
		await act(async () => {
			hookResult.acknowledgeNotifications()
		})

		expect(hookResult.notificationsGranted).toBe(true)
	})

	it('deferring notifications hides the disclosure without persisting an acknowledgment', async () => {
		mockLocationAcknowledged = true
		await renderProbe(true)

		act(() => {
			hookResult.deferNotifications()
		})

		expect(hookResult.activeDisclosure).toBeNull()
		expect(mockPersistDisclosureAcknowledged).not.toHaveBeenCalledWith('notifications')
	})
})
