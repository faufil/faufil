import { TRPCError } from '@trpc/server'

// Shared by the Organization and Operation invitation routers. A non-PENDING
// invitation (accepted, declined, or cancelled because its Agent was disabled)
// no longer opens anything, the shell-account completion included.
export function assertInvitationPending(invitation: { status: string }): void {
	if (invitation.status !== 'PENDING') {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invitation is no longer pending' })
	}
}
