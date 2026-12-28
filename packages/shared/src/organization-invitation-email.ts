import { db, sendEmail } from '@faufil/db'

import { buildInvitationEmail } from './invitation-email-content'
import { invitationLink, issueAccountSecret } from './shell-account'
import { getWebOrigin } from './web-origin'

// Same TTL as operationInvitationRouter — no per-Organization configurability
// yet (it would be the first per-Organization setting).
export const INVITATION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const INVITATION_TTL_DAYS = INVITATION_TTL_MS / (24 * 60 * 60 * 1000)

// Mentions the validity duration, the same phrasing convention as the
// magic-link/reset-password emails in db/src/auth.ts ("Ce lien expire dans …").
// Also mentions the App Terrain as a second acceptance path
// (it can accept too). `buildFieldAppInstallParagraphHtml` names the install page
// (field.faufil.org/install, same as operationInvitationRouter's email). The web
// link stays the primary path and is unchanged.
// The link carries the account secret when the invitee's account is unused.
export async function sendOrganizationInvitationEmail(
	invitation: { id: string; email: string; expiresAt: Date },
	organizationName: string,
) {
	const secret = await issueAccountSecret(db, invitation)
	const url = invitationLink(`${getWebOrigin()}/organization-invitations/${invitation.id}`, secret)
	await sendEmail({
		to: invitation.email,
		...buildInvitationEmail('organization', organizationName, url, INVITATION_TTL_DAYS),
	})
}
