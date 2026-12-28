const mockCancelDisplayedWhere = jest.fn(async (_picks: (data: object) => boolean) => {})
jest.mock('./notify-kit-provider', () => ({
	notifyKitProvider: {
		cancelDisplayedWhere: (picks: (data: object) => boolean) => mockCancelDisplayedWhere(picks),
	},
}))

import { AppState, Platform } from 'react-native'

import { clearExpiredNotificationsWhenActive } from './clear-expired'
import { expiresOnItsOwn } from './notification-expiry'

// What leaves the shade on its own.
describe('expiresOnItsOwn', () => {
	it.each([
		[{ family: 'information', code: 'ASSET_STATUS_CHANGED' }, true],
		[{ family: 'destination', code: 'POI_ASSIGNMENT_ARRIVED' }, true],
		[{ family: 'destination', code: 'POI_ASSIGNMENT_UNASSIGNED' }, true],
		// A destination received waits for the arrival or the withdrawal that replaces it.
		[{ family: 'destination', code: 'POI_ASSIGNMENT_CREATED' }, false],
		[{ family: 'sos', code: 'ALERT_RAISED' }, false],
		[{ family: 'message', code: 'MESSAGE_SENT' }, false],
		// The tracking notification carries no family.
		[{ target: 'Me' }, false],
	])('%j → %s', (data, expected) => {
		expect(expiresOnItsOwn(data)).toBe(expected)
	})
})

describe('clearExpiredNotificationsWhenActive', () => {
	const original = Platform.OS
	afterEach(() => {
		Platform.OS = original
		mockCancelDisplayedWhere.mockClear()
	})

	it('clears on iPhone at once and each time the app comes to the front', () => {
		Platform.OS = 'ios'
		const listeners: Array<(state: string) => void> = []
		const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
			listeners.push(listener as (state: string) => void)
			return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>
		})
		clearExpiredNotificationsWhenActive()
		for (const listener of listeners) listener('background')
		for (const listener of listeners) listener('active')
		expect(mockCancelDisplayedWhere).toHaveBeenCalledTimes(2)
		expect(mockCancelDisplayedWhere).toHaveBeenCalledWith(expiresOnItsOwn)
		spy.mockRestore()
	})

	it('leaves Android to its 12 h timer', () => {
		Platform.OS = 'android'
		clearExpiredNotificationsWhenActive()
		expect(mockCancelDisplayedWhere).not.toHaveBeenCalled()
	})
})
