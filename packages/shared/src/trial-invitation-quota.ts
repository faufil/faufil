// Quota of invitation emails for an Organisation `TRIAL`: 50 in 24 hours per Organisation,
// 3 in 24 hours to the same address from the same Organisation, first send and re-send counted.
// In memory (`createRateLimiter`): a restart resets the counters, accepted by the issue.
import {
	TRIAL_INVITATION_EMAIL_WINDOW_MS,
	TRIAL_INVITATION_LIMIT_MESSAGE,
	TRIAL_MAX_INVITATION_EMAILS_PER_ADDRESS,
	TRIAL_MAX_INVITATION_EMAILS_PER_ORGANIZATION,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { getOrganizationTier } from './operation-planned-end'
import { createRateLimiter } from './rate-limit'

const perOrganization = createRateLimiter({
	windowMs: TRIAL_INVITATION_EMAIL_WINDOW_MS,
	max: TRIAL_MAX_INVITATION_EMAILS_PER_ORGANIZATION,
})
const perAddress = createRateLimiter({
	windowMs: TRIAL_INVITATION_EMAIL_WINDOW_MS,
	max: TRIAL_MAX_INVITATION_EMAILS_PER_ADDRESS,
})

const noop = () => {}

// Takes one email from the quota, before anything is written. Returns the function that gives it
// back, to call when the email is not sent after all. Over the limit: `TOO_MANY_REQUESTS`.
export async function reserveInvitationEmail(
	organizationId: string | null,
	email: string,
): Promise<() => void> {
	if (!organizationId) return noop
	if ((await getOrganizationTier(organizationId)) !== 'TRIAL') return noop

	const addressKey = `${organizationId}:${email.toLowerCase()}`
	if (!perOrganization(organizationId)) throw quotaReached()
	if (!perAddress(addressKey)) {
		perOrganization.release(organizationId)
		throw quotaReached()
	}
	return () => {
		perOrganization.release(organizationId)
		perAddress.release(addressKey)
	}
}

// Runs `send` with one email reserved from the quota, given back if `send` throws.
export async function withTrialInvitationEmail<T>(
	organizationId: string | null,
	email: string,
	send: () => Promise<T>,
): Promise<T> {
	const release = await reserveInvitationEmail(organizationId, email)
	try {
		return await send()
	} catch (error) {
		release()
		throw error
	}
}

function quotaReached() {
	return new TRPCError({ code: 'TOO_MANY_REQUESTS', message: TRIAL_INVITATION_LIMIT_MESSAGE })
}
