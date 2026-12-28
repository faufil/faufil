import { shouldSuppressNotification } from './notification-suppression'

describe('shouldSuppressNotification', () => {
	it('suppresses when the app is on screen with the target tab open', () => {
		expect(shouldSuppressNotification('Messages', 'Messages', true)).toBe(true)
		expect(shouldSuppressNotification('Me', 'Me', true)).toBe(true)
	})

	it('fires when another tab is open', () => {
		expect(shouldSuppressNotification('Map', 'Messages', true)).toBe(false)
		expect(shouldSuppressNotification('More', 'Me', true)).toBe(false)
	})

	// Phone in a pocket, "Moi" left open: nobody is looking at it.
	it('fires when the app is in the background, whatever tab was left open', () => {
		expect(shouldSuppressNotification('Me', 'Me', false)).toBe(false)
		expect(shouldSuppressNotification('Messages', 'Messages', false)).toBe(false)
	})
})
