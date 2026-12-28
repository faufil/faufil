import { messagesTabBadge, totalUnreadMessages } from './messages-tab-badge'

describe('Messages tab badge', () => {
	it('sums the unread counts of every fil', () => {
		expect(totalUnreadMessages([{ unreadCount: 1 }, { unreadCount: 2 }])).toBe(3)
	})

	it('shows 1, 9 and 9+, and nothing once everything is read', () => {
		expect(messagesTabBadge(0)).toBeUndefined()
		expect(messagesTabBadge(1)).toBe('1')
		expect(messagesTabBadge(9)).toBe('9')
		expect(messagesTabBadge(10)).toBe('9+')
	})
})
