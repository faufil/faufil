import { INVITATION_EMAIL_FAILED_MESSAGE, TRIAL_PARTICIPANT_LIMIT_MESSAGE } from '@faufil/domain'
import { TRPCClientError } from '@trpc/client'

import type { FailReason } from './person-rows'

// What a failed add, invitation or re-send means for its line. `stale`: someone else got
// there first (member already, invitation accepted or cancelled, Moyen deleted), the lists reload.
// `forbidden`: the right was withdrawn meanwhile. `quota`: the trial's invitation emails.
export type ActionOutcome = FailReason | 'stale' | 'forbidden'

export function classifyActionError(error: unknown): ActionOutcome {
	if (!(error instanceof TRPCClientError)) return error instanceof TypeError ? 'offline' : 'other'
	const code = error.data?.code as string | undefined
	if (code === undefined) return 'offline'
	if (error.message === TRIAL_PARTICIPANT_LIMIT_MESSAGE) return 'trialLimit'
	if (error.message === INVITATION_EMAIL_FAILED_MESSAGE) return 'sendFailed'
	if (code === 'TOO_MANY_REQUESTS') return 'quota'
	if (error.message === 'An Agent cannot be invited') return 'refused'
	if (code === 'CONFLICT' || code === 'NOT_FOUND') return 'stale'
	if (error.message === 'Invitation is no longer pending') return 'stale'
	if (code === 'FORBIDDEN') return 'forbidden'
	return 'other'
}
