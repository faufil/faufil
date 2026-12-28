import { hasUnreadMessages } from './unread-messages'

describe('hasUnreadMessages (single server-truth source)', () => {
	it('is false with no fils at all', () => {
		expect(hasUnreadMessages([])).toBe(false)
	})

	it('is false when every fil has an unreadCount of 0', () => {
		expect(hasUnreadMessages([{ unreadCount: 0 }, { unreadCount: 0 }])).toBe(false)
	})

	it('is true as soon as one fil has a positive unreadCount', () => {
		expect(hasUnreadMessages([{ unreadCount: 0 }, { unreadCount: 3 }])).toBe(true)
	})
})
