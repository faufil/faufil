import { createOrganizationProvisioningInviteInputSchema } from '@faufil/domain'
import { describe, expect, it } from 'vitest'

import { buildProvisioningInviteEmail } from './provisioning-invite-email-content'

const url = 'https://faufil.app/org-invite/0190b4c2-0000-7000-8000-000000000000?lang=fr'
// Noon in Paris, so the written date is the same in every time zone the tests run in.
const expiresAt = new Date('2027-01-06T11:00:00Z')

function build(tier: 'TRIAL' | 'FREE' | 'PAID', locale: 'fr' | 'en') {
	return buildProvisioningInviteEmail({ tier, locale, url, expiresAt })
}

describe('provisioning invite email', () => {
	it('writes the TRIAL email in French', () => {
		const { subject, html } = build('TRIAL', 'fr')
		expect(subject).toBe('Votre essai de Faufil')
		expect(html).toContain('Bonjour,')
		expect(html).toContain('>Créer mon compte</a>')
		expect(html).toContain('Les 24 heures ne commencent pas maintenant.')
		expect(html).toContain('expire le 6 janvier 2027.')
		expect(html).toContain("Ignorez cet e-mail, aucun compte n'est créé.")
	})

	it('writes the TRIAL email in English', () => {
		const { subject, html } = build('TRIAL', 'en')
		expect(subject).toBe('Your Faufil trial')
		expect(html).toContain('Hello,')
		expect(html).toContain('>Create my account</a>')
		expect(html).toContain('The 24 hours do not start now.')
		expect(html).toContain('expires on 6 January 2027.')
		expect(html).toContain('no account will be created')
	})

	it('writes the address in clear under the button, with no image', () => {
		const { html } = build('TRIAL', 'fr')
		expect(html).toContain(`<a href="${url}">${url}</a>`)
		expect(html).not.toMatch(/<img/i)
	})

	it('leaves the App Terrain paragraph out of the TRIAL email', () => {
		expect(build('TRIAL', 'fr').html).not.toContain('Faufil Terrain')
		expect(build('TRIAL', 'en').html).not.toContain('Faufil Terrain')
	})

	it.each(['FREE', 'PAID'] as const)('keeps the %s email text in French', (tier) => {
		const { subject, html } = build(tier, 'fr')
		expect(subject).toBe('Créez votre Organisation sur Faufil')
		expect(html).toContain('Vous pouvez créer votre Organisation sur Faufil.')
		expect(html).toContain('Ce lien est à usage unique et expire le 6 janvier 2027.')
		expect(html).toContain("installez d'abord Faufil Terrain")
	})

	it.each(['FREE', 'PAID'] as const)('translates the %s email into English', (tier) => {
		const { subject, html } = build(tier, 'en')
		expect(subject).toBe('Create your Organization on Faufil')
		expect(html).toContain('You can create your Organization on Faufil.')
		expect(html).toContain('This link can be used once and expires on 6 January 2027.')
		expect(html).toContain('first install Faufil Terrain')
		expect(html).not.toContain('navigateur')
	})
})

describe('provisioning invite input locale', () => {
	const base = { email: 'a@example.test', tier: 'TRIAL' as const }

	it('accepts fr, en, or no locale', () => {
		expect(createOrganizationProvisioningInviteInputSchema.parse(base).locale).toBeUndefined()
		expect(
			createOrganizationProvisioningInviteInputSchema.parse({ ...base, locale: 'en' }).locale,
		).toBe('en')
		expect(
			createOrganizationProvisioningInviteInputSchema.parse({ ...base, locale: 'fr' }).locale,
		).toBe('fr')
	})

	it('refuses an unknown locale', () => {
		expect(
			createOrganizationProvisioningInviteInputSchema.safeParse({ ...base, locale: 'de' }).success,
		).toBe(false)
	})
})
