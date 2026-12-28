import { sendEmail } from '@faufil/db'
import type { OrganizationTier } from '@faufil/domain'

import {
	type ProvisioningInviteLocale,
	buildProvisioningInviteEmail,
	buildProvisioningInviteUrl,
} from './provisioning-invite-email-content'

// The claim link, by email. In `locale`, French when absent; the
// text itself lives in provisioning-invite-email-content.ts.
export async function sendProvisioningInviteEmail(
	email: string,
	inviteId: string,
	expiresAt: Date,
	{ tier, locale = 'fr' }: { tier: OrganizationTier; locale?: ProvisioningInviteLocale },
) {
	const url = buildProvisioningInviteUrl(inviteId, locale)
	const { subject, html } = buildProvisioningInviteEmail({ tier, locale, url, expiresAt })
	await sendEmail({ to: email, subject, html })
}
