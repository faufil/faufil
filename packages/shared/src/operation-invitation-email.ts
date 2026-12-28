import { type db, sendEmail } from '@faufil/db'
import { INVITATION_EMAIL_FAILED_MESSAGE, type OperationInvitation } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { buildInvitationEmail } from './invitation-email-content'
import type { Transaction } from './live-organization'
import { invitationLink, issueAccountSecret } from './shell-account'
import { reserveInvitationEmail } from './trial-invitation-quota'
import { getWebOrigin } from './web-origin'

// §2.3.3: 30 days by default; per-Organization configurability is deferred.
export const INVITATION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const INVITATION_TTL_DAYS = INVITATION_TTL_MS / (24 * 60 * 60 * 1000)

// The "invite someone in" email. A failed send throws a fixed message the App PC recognizes
// and gives back the trial quota (refused here, inside the caller's transaction).
// The link carries the account secret when the invitee's account is unused.
export async function sendInvitationEmail(
	executor: typeof db | Transaction,
	invitation: OperationInvitation,
	operation: { name: string; owningOrganizationId: string | null },
) {
	const secret = await issueAccountSecret(executor, invitation)
	const url = invitationLink(`${getWebOrigin()}/invitations/${invitation.id}`, secret)
	const release = await reserveInvitationEmail(operation.owningOrganizationId, invitation.email)
	try {
		await sendEmail({
			to: invitation.email,
			...buildInvitationEmail('operation', operation.name, url, INVITATION_TTL_DAYS),
		})
	} catch (cause) {
		release()
		throw new TRPCError({
			code: 'INTERNAL_SERVER_ERROR',
			message: INVITATION_EMAIL_FAILED_MESSAGE,
			cause,
		})
	}
}
