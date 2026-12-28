import { describe, expect, it } from 'vitest'

import { buildInvitationEmail } from './invitation-email-content'

describe('buildInvitationEmail', () => {
	const hostile = `Crue <a href="https://evil.test">"ici"</a> & co'`
	const link = 'https://app.test/invitations/1?secret=a&b="c"'

	it.each(['operation', 'organization'] as const)(
		'escapes the %s name and the link in the HTML body',
		(target) => {
			const { html } = buildInvitationEmail(target, hostile, link, 30)
			expect(html).not.toContain('<a href="https://evil.test">')
			expect(html).toContain(
				"Crue &lt;a href=&quot;https://evil.test&quot;&gt;&quot;ici&quot;&lt;/a&gt; &amp; co'",
			)
			expect(html).toContain('href="https://app.test/invitations/1?secret=a&amp;b=&quot;c&quot;"')
		},
	)

	it('keeps the name as typed in the plain-text subject', () => {
		const { subject } = buildInvitationEmail('operation', 'Crue <Loire>', 'https://app.test', 30)
		expect(subject).toBe("Invitation à rejoindre l'opération Crue <Loire> sur Faufil")
	})
})
