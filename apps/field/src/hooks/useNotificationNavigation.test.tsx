import TestRenderer, { act } from 'react-test-renderer'

// Mirrors useResetPasswordDeepLink.test.tsx's own Probe-component pattern —
// this repo's tests never use @testing-library/react-native's renderHook, so
// the hook under test gets a throwaway host component that calls it and
// stashes the result on a module-level variable for assertions.
//
// Mocked at the ../lib/notifications interface boundary, not the backing
// react-native-notify-kit library — the hook only ever depends on
// NotificationProvider's shape, so the test shouldn't need to know
// which library implements it either. PRESS-only filtering (dropping other
// event types like dismissal) now lives inside the provider implementation,
// not the hook — covered by notify-kit-provider.test.ts instead of here.
let mockInitialData: Record<string, unknown> | undefined
const mockPressListeners: Array<(data: Record<string, unknown> | undefined) => void> = []

jest.mock('../lib/notifications', () => ({
	notificationProvider: {
		getInitialNotificationData: () => Promise.resolve(mockInitialData),
		onNotificationPress: (listener: (data: Record<string, unknown> | undefined) => void) => {
			mockPressListeners.push(listener)
			return () => {}
		},
	},
}))

import { peekInAppAction } from '../lib/notifications/in-app-action'
import { useNotificationNavigation } from './useNotificationNavigation'

let hookResult: ReturnType<typeof useNotificationNavigation>

function Probe() {
	hookResult = useNotificationNavigation()
	return null
}

async function renderProbe() {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(<Probe />)
	})
	return renderer
}

beforeEach(() => {
	mockInitialData = undefined
	mockPressListeners.length = 0
})

describe('useNotificationNavigation', () => {
	it('starts with no target when the app opens with no notification involved', async () => {
		await renderProbe()
		expect(hookResult.target).toBeNull()
	})

	it('targets Messages when the app was cold-launched by tapping a Broadcast/message notification', async () => {
		mockInitialData = { target: 'Messages' }
		await renderProbe()
		expect(hookResult.target).toBe('Messages')
	})

	it('targets Me when the app was cold-launched by tapping a POI arrival notification', async () => {
		mockInitialData = { target: 'Me' }
		await renderProbe()
		expect(hookResult.target).toBe('Me')
	})

	it('ignores a cold-launch notification carrying no recognized target', async () => {
		mockInitialData = {}
		await renderProbe()
		expect(hookResult.target).toBeNull()
	})

	it('targets Messages on a press fired while the app is already running', async () => {
		await renderProbe()
		expect(hookResult.target).toBeNull()

		act(() => {
			for (const listener of mockPressListeners) listener({ target: 'Messages' })
		})
		expect(hookResult.target).toBe('Messages')
	})

	it('targets Me on a press for a POI arrival notification fired while the app is already running', async () => {
		await renderProbe()

		act(() => {
			for (const listener of mockPressListeners) listener({ target: 'Me' })
		})
		expect(hookResult.target).toBe('Me')
	})

	it('clear() resets the target back to null', async () => {
		mockInitialData = { target: 'Messages' }
		const renderer = await renderProbe()
		expect(hookResult.target).toBe('Messages')

		act(() => {
			hookResult.clear()
		})
		await act(async () => {
			renderer.update(<Probe />)
		})
		expect(hookResult.target).toBeNull()
	})

	// A button pressed for a cold start or with the app open: its screen does the gesture.
	it('keeps a button for its screen instead of switching tab', async () => {
		mockInitialData = {
			target: 'Alerts',
			action: 'acknowledge',
			alertId: 'a1',
			operationId: 'op-1',
		}
		await renderProbe()
		expect(hookResult.target).toBeNull()
		expect(await peekInAppAction()).toMatchObject({ action: 'acknowledge', alertId: 'a1' })
	})
})
