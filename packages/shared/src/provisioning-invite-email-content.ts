import { type OrganizationTier, buildFieldAppInstallUrl, escapeHtml } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'

import { buildFieldAppInstallParagraphHtml } from './invitation-email'
import { getWebOrigin } from './web-origin'

// The language of one send: the email and its link. Never stored.
export type ProvisioningInviteLocale = 'fr' | 'en'

const DATE_LOCALES: Record<ProvisioningInviteLocale, string> = { fr: 'fr-FR', en: 'en-GB' }

// The claim page `apps/command` builds client-side for "Copier le lien", plus the
// language: the page opens in it unless the person already chose one.
export function buildProvisioningInviteUrl(
	inviteId: string,
	locale: ProvisioningInviteLocale,
): string {
	return `${getWebOrigin()}/org-invite/${inviteId}?lang=${locale}`
}

function formatExpiry(expiresAt: Date, locale: ProvisioningInviteLocale): string {
	return expiresAt.toLocaleDateString(DATE_LOCALES[locale], {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'Europe/Paris',
	})
}

// The French paragraph is the one every other invitation email shares; only this
// email is ever sent in English.
function fieldAppInstallParagraphHtml(locale: ProvisioningInviteLocale): string {
	if (locale === 'fr') return buildFieldAppInstallParagraphHtml()
	const installUrl = escapeHtml(buildFieldAppInstallUrl())
	return `<p>The link above opens in a browser (Faufil Coordination). If you join from your phone, first install Faufil Terrain: <a href="${installUrl}">${installUrl}</a>.</p>`
}

const BUTTON_STYLE =
	'display:inline-block;padding:12px 20px;border-radius:10px;font-weight:700;text-decoration:none;background:#366f00;color:#ffffff;border:1px solid #366f00'
const MUTED_STYLE = 'color:#5d5650'

// The TRIAL email (maquette docs/design-refs/1962-essai-24h, 02-email*)
// says the 24 hours start later and leaves out the App Terrain paragraph: the trial
// starts on a computer, the team gets the QR code later. FREE and PAID keep the
// App Terrain paragraph. The address is also written out for clients that block HTML; no
// remote image, no tracking pixel.
export function buildProvisioningInviteEmail(input: {
	tier: OrganizationTier
	locale: ProvisioningInviteLocale
	url: string
	expiresAt: Date
}): { subject: string; html: string } {
	const i18n = createI18nInstance(input.locale)
	const t = (key: string, params?: Record<string, string>) =>
		escapeHtml(i18n.t(`provisioningInviteEmail.${key}`, params))
	const date = formatExpiry(input.expiresAt, input.locale)
	const url = escapeHtml(input.url)

	if (input.tier !== 'TRIAL') {
		return {
			subject: i18n.t('provisioningInviteEmail.subject'),
			html: `<p>${t('intro')}</p><p><a href="${url}">${url}</a></p><p>${t('expiry', { date })}</p>${fieldAppInstallParagraphHtml(input.locale)}`,
		}
	}
	return {
		subject: i18n.t('provisioningInviteEmail.trialSubject'),
		html: [
			`<p>${t('greeting')}</p>`,
			`<p>${t('trialIntro')}</p>`,
			`<p><a href="${url}" style="${BUTTON_STYLE}">${t('trialButton')}</a></p>`,
			`<p style="${MUTED_STYLE}"><a href="${url}">${url}</a></p>`,
			`<p>${t('trialNotStarted')}</p>`,
			`<p style="${MUTED_STYLE}">${t('trialExpiry', { date })}</p>`,
			`<p style="${MUTED_STYLE}">${t('trialNotRequested')}</p>`,
		].join(''),
	}
}
