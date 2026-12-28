// Talks to apps/api's pre-auth `/api/org-invite` route — a plain fetch,
// not tRPC: creating an account has no session yet to thread through a tRPC context.
// Error codes mirror apps/api/src/org-invite.ts's, by hand; `UNKNOWN` covers the rest.
import type { ActivityId, ActivityLocale } from '@faufil/domain'
import { API_URL } from './runtime-config'

export type OrgInviteErrorCode =
	| 'INVALID_INVITE'
	| 'INVALID_BODY'
	| 'TAG_TAKEN'
	| 'EMAIL_TAKEN'
	| 'CONSENT_REQUIRED'
	| 'RATE_LIMITED'
	| 'PROVISION_FAILED'
	| 'UNKNOWN'

export class OrgInviteError extends Error {
	constructor(public code: OrgInviteErrorCode) {
		super(code)
		this.name = 'OrgInviteError'
	}
}

const KNOWN_CODES: OrgInviteErrorCode[] = [
	'INVALID_INVITE',
	'INVALID_BODY',
	'TAG_TAKEN',
	'EMAIL_TAKEN',
	'CONSENT_REQUIRED',
	'RATE_LIMITED',
	'PROVISION_FAILED',
]

async function errorFromResponse(response: Response): Promise<OrgInviteError> {
	const body = (await response.json().catch(() => null)) as { error?: string } | null
	const code = KNOWN_CODES.find((c) => c === body?.error) ?? 'UNKNOWN'
	return new OrgInviteError(code)
}

export interface OrgInviteClaimInfo {
	email: string
	tier: 'FREE' | 'PAID' | 'TRIAL'
}

// Null means "invalid, undistinguished" — consumed, revoked and expired all
// answer the exact same 403 by design,
// so the claim page can't and shouldn't try to tell them apart.
export async function getOrgInviteClaimInfo(inviteId: string): Promise<OrgInviteClaimInfo | null> {
	const response = await fetch(`${API_URL}/api/org-invite/${inviteId}`)
	if (!response.ok) return null
	return (await response.json()) as OrgInviteClaimInfo
}

// No tag (derived by the server); `trialConsent` checked against the Tier.
export interface AcceptOrgInviteInput {
	organizationName: string
	adminName: string
	password: string
	trialConsent?: boolean
	activity?: ActivityId // Step 2, and the language its Type names are written in
	locale?: ActivityLocale
}

export async function acceptOrgInvite(
	inviteId: string,
	input: AcceptOrgInviteInput,
): Promise<{ organizationId: string }> {
	const response = await fetch(`${API_URL}/api/org-invite/${inviteId}/accept`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(input),
	})
	if (!response.ok) throw await errorFromResponse(response)
	return (await response.json()) as { organizationId: string }
}
