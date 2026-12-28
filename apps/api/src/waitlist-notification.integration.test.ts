import { describe, expect, it } from 'vitest'

import { notification } from './waitlist'

describe('waitlist notification', () => {
	it('escapes the address and the locale sent by the public form', () => {
		const { html } = notification('a@example.test', '<img src=x onerror="y">', 'waitlist', false)

		expect(html).not.toContain('<img')
		expect(html).toContain('&lt;img src=x onerror=&quot;y&quot;&gt;')
	})
})
