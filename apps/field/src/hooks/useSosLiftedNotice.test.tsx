import TestRenderer, { act } from 'react-test-renderer'

// The last registered listener, to replay an `alert.changed` the way the stream would.
let mockRealtimeListener: ((event: unknown) => void) | null = null
jest.mock('./useFieldRealtimeEvent', () => ({
	useFieldRealtimeEvent: (listener: (event: unknown) => void) => {
		mockRealtimeListener = listener
	},
}))
jest.mock('./useFieldSession', () => ({
	useFieldSession: () => ({ session: { user: { id: 'user-me' } } }),
}))
const mockDisplaySosLifted = jest.fn(async () => undefined)
jest.mock('../lib/notifications/sos-lifted-notification', () => ({
	displaySosLiftedNotification: (...args: unknown[]) => mockDisplaySosLifted(...(args as [])),
}))

import { AppState } from 'react-native'

import {
	notificationKeySeenBefore,
	resetShownNotificationKeysForTests,
} from '../lib/notifications/shown-notification-keys'

import { type SosLiftedNoticeApi, useSosLiftedNotice } from './useSosLiftedNotice'

let notice: SosLiftedNoticeApi
let renderer: TestRenderer.ReactTestRenderer | null = null

async function mount() {
	function Probe() {
		notice = useSosLiftedNotice()
		return null
	}
	await act(async () => {
		renderer = TestRenderer.create(<Probe />)
	})
}

function liftedEvent(closedBy: string) {
	return {
		type: 'alert.changed',
		operationId: 'op',
		alert: { id: 'a1', cause: 'sos', state: 'closed', userId: 'user-me', closedBy },
	}
}

async function receive(event: unknown, appState: string) {
	Object.defineProperty(AppState, 'currentState', { value: appState, configurable: true })
	await act(async () => {
		mockRealtimeListener?.(event)
	})
}

afterEach(async () => {
	await act(async () => {
		renderer?.unmount()
	})
	renderer = null
	mockDisplaySosLifted.mockClear()
	mockRealtimeListener = null
	resetShownNotificationKeysForTests()
})

describe('useSosLiftedNotice', () => {
	it('says so on screen when the app is open, and keeps the push from ringing', async () => {
		await mount()
		await receive(liftedEvent('coordinator'), 'active')
		expect(notice.shown).toBe(true)
		expect(mockDisplaySosLifted).not.toHaveBeenCalled()
		// The push handler checks this same key before ringing.
		expect(notificationKeySeenBefore('alert-a1-lifted')).toBe(true)

		await act(async () => notice.dismiss())
		expect(notice.shown).toBe(false)
	})

	it('posts one ordinary notification when the app is not on screen', async () => {
		await mount()
		await receive(liftedEvent('coordinator'), 'background')
		await receive(liftedEvent('coordinator'), 'background')
		expect(mockDisplaySosLifted).toHaveBeenCalledTimes(1)
		expect(mockDisplaySosLifted).toHaveBeenCalledWith(
			'alert-a1-lifted',
			'field.notifications.push.sosLifted.title',
			'field.notifications.push.sosLifted.body',
		)
	})

	it('stays quiet when the person lifted the SOS themselves', async () => {
		await mount()
		await receive(liftedEvent('user-me'), 'active')
		await receive(liftedEvent('user-me'), 'background')
		expect(notice.shown).toBe(false)
		expect(mockDisplaySosLifted).not.toHaveBeenCalled()
	})
})
