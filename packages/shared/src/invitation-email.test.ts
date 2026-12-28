import { UNIVERSAL_LINK_DOMAIN } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { buildFieldAppInstallParagraphHtml } from './invitation-email'

// Both invitation emails' account of "how do I open this" comes from
// this one function; a unit test here covers both callers without needing the
// SMTP-relay infrastructure operation-invitation.integration.test.ts and
// organization-invitation.integration.test.ts would need to assert on
// delivered email content (no such convention exists in this repo yet, see
// auth.magic-link.test.ts's own note on that).
describe('buildFieldAppInstallParagraphHtml', () => {
	it('links to the field.faufil.org/install page', () => {
		const html = buildFieldAppInstallParagraphHtml()
		expect(html).toContain(`https://${UNIVERSAL_LINK_DOMAIN}/install`)
	})

	it('says which link is the browser one and which is the phone one', () => {
		const html = buildFieldAppInstallParagraphHtml()
		expect(html).toContain('navigateur')
		expect(html).toContain('téléphone')
	})
})
