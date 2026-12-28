import { afterEach, describe, expect, it } from 'vitest'

import { readInvitationCode } from './complete-shell-account-form'

describe('readInvitationCode', () => {
	afterEach(() => {
		window.location.hash = ''
	})

	it('reads the secret from the link fragment', () => {
		window.location.hash = '#code=abc-DEF_123'
		expect(readInvitationCode()).toBe('abc-DEF_123')
	})

	it('is null when the page was opened without it', () => {
		expect(readInvitationCode()).toBeNull()
	})
})
