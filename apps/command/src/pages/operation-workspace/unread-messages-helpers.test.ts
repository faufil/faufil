import { describe, expect, it } from 'vitest'

import { formatUnreadBadge, unreadDocumentTitle } from './unread-messages-helpers'

describe('formatUnreadBadge', () => {
	it('renders nothing at zero', () => {
		expect(formatUnreadBadge(0)).toBeNull()
	})
	it('renders the count up to 99, then 99+', () => {
		expect(formatUnreadBadge(3)).toBe('3')
		expect(formatUnreadBadge(99)).toBe('99')
		expect(formatUnreadBadge(100)).toBe('99+')
	})
})

describe('unreadDocumentTitle', () => {
	it('prefixes the count, and leaves the title alone at zero', () => {
		expect(unreadDocumentTitle(3, 'Lyon gourmand')).toBe('(3) Lyon gourmand')
		expect(unreadDocumentTitle(0, 'Lyon gourmand')).toBe('Lyon gourmand')
	})
})
