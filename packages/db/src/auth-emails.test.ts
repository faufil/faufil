import { describe, expect, it } from 'vitest'

import { activationEmail, passwordResetEmail } from './auth-emails'

describe('auth emails', () => {
	it('escapes the Organization name and the link in the activation email', () => {
		const { html } = activationEmail('https://app.test/reset?a=1&b="2"', `Secours <b>"Val"</b>`)

		expect(html).not.toContain('<b>')
		expect(html).toContain('« Secours &lt;b&gt;&quot;Val&quot;&lt;/b&gt; »')
		expect(html).toContain('href="https://app.test/reset?a=1&amp;b=&quot;2&quot;"')
	})

	it('escapes the link in the password reset email', () => {
		const { html } = passwordResetEmail('https://app.test/reset?a=1&b=2')

		expect(html).toContain('href="https://app.test/reset?a=1&amp;b=2"')
	})
})
