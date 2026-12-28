import { escapeHtml } from '@faufil/domain'

import { buildFieldAppInstallParagraphHtml } from './invitation-email'

const TARGET_LABEL = { operation: "l'opération", organization: "l'organisation" } as const

// The Operation or Organization name is typed by a user. Escaped, it can't add a
// link or markup to an email sent from Faufil's address. The subject is plain text and
// keeps the name as typed.
export function buildInvitationEmail(
	target: keyof typeof TARGET_LABEL,
	name: string,
	url: string,
	ttlDays: number,
): { subject: string; html: string } {
	const label = TARGET_LABEL[target]
	const safeName = escapeHtml(name)
	const safeUrl = escapeHtml(url)
	return {
		subject: `Invitation à rejoindre ${label} ${name} sur Faufil`,
		html: `<p>Vous avez été invité·e à rejoindre ${label} "${safeName}" sur Faufil.</p><p><a href="${safeUrl}">${safeUrl}</a></p><p>Cette invitation expire dans ${ttlDays} jours.</p>${buildFieldAppInstallParagraphHtml()}`,
	}
}
