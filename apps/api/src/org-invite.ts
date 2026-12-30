// The self-service replacement for the `provision:org` kubectl path. Pre-auth,
// plain Hono route (not tRPC) — same rationale as waitlist.ts/join-account.ts: creating an account
// has no session yet to thread through a tRPC context.

import { auth, db, eq, organizationProvisioningInvites, users } from '@faufil/db'
import {
	acceptOrganizationProvisioningInviteInputSchema,
	resolveOrganizationProvisioningInviteStatus,
} from '@faufil/domain'
import { createRateLimiter, logInstanceAuditEvent, provisionOrganization } from '@faufil/shared'
import { Hono } from 'hono'

import { isOrganizationTagTaken, provisionWithDerivedTag } from './org-invite-tag'

// Caps *claim attempts* per invite id (same rationale as joinAccountRateLimited);
// manual revocation stays the real off-switch.
export const orgInviteRateLimited = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 10 })

// Shared by GET and the accept POST: an invite that isn't `pending` (already
// used, revoked, or past its expiry) is treated as if it didn't exist — the
// ticket's own acceptance criterion is that all three answer the exact same
// refusal, undistinguished, both at open time and re-checked at submit time.
async function loadPendingInvite(id: string) {
	const [invite] = await db
		.select()
		.from(organizationProvisioningInvites)
		.where(eq(organizationProvisioningInvites.id, id))
	if (!invite) return null
	if (resolveOrganizationProvisioningInviteStatus(invite, new Date()) !== 'pending') return null
	return invite
}

export const orgInvite = new Hono()

// No auth: the claim screen must be able to show the email/Tier the token carries as soon as it's
// opened — same "confidential id is the authorization" precedent as operationJoinLink.get.
orgInvite.get('/:id', async (c) => {
	const invite = await loadPendingInvite(c.req.param('id'))
	if (!invite) return c.json({ error: 'INVALID_INVITE' }, 403)
	return c.json({ email: invite.email, tier: invite.tier })
})

orgInvite.post('/:id/accept', async (c) => {
	const id = c.req.param('id')
	if (!orgInviteRateLimited(id)) return c.json({ error: 'RATE_LIMITED' }, 429)

	// Re-validated: a link opened, left idle, then revoked must not be claimable.
	const invite = await loadPendingInvite(id)
	if (!invite) return c.json({ error: 'INVALID_INVITE' }, 403)

	const body = await c.req.json().catch(() => null)
	// No `tier` in this schema: a client-sent one is dropped by the parse.
	const parsed = acceptOrganizationProvisioningInviteInputSchema.safeParse(body)
	if (!parsed.success) return c.json({ error: 'INVALID_BODY' }, 400)
	const { organizationName, tag, adminName, password, trialConsent, activity, locale } = parsed.data

	// A trial needs the consent of the people tracked, per the invite's Tier.
	const isTrial = invite.tier === 'TRIAL'
	if (isTrial && trialConsent !== true) return c.json({ error: 'CONSENT_REQUIRED' }, 400)

	// Pre-check a client-chosen tag + email BEFORE creating anything: a collision
	// is a field error, never a 500 or an orphan account. A derived tag
	// finds a free one by itself.
	if (tag && (await isOrganizationTagTaken(tag))) return c.json({ error: 'TAG_TAKEN' }, 409)

	const [existingUser] = await db
		.select({ id: users.id })
		.from(users)
		.where(eq(users.email, invite.email))
	if (existingUser) return c.json({ error: 'EMAIL_TAKEN' }, 409)

	const signUp = await auth.api.signUpEmail({
		body: { email: invite.email, password, name: adminName },
	})
	// A self-chosen password at signup, same as setup.ts's createFirstAdmin: left at Better
	// Auth's `emailVerified: false` sign-up default, the magic-link plugin's
	// `revokeUnprovenAccountAccess` would delete this same password on first magic-link use.
	await db.update(users).set({ emailVerified: true }).where(eq(users.id, signUp.user.id))

	try {
		// The jeton, not the client, carries the Tier.
		const provision = (organizationTag: string) =>
			provisionOrganization({
				ownerUserId: signUp.user.id,
				name: organizationName,
				tag: organizationTag,
				tier: invite.tier,
				activity,
				locale,
			})
		const organization = await (tag
			? provision(tag)
			: provisionWithDerivedTag(organizationName, provision))

		await db
			.update(organizationProvisioningInvites)
			.set({ usedAt: new Date(), organizationId: organization.id })
			.where(eq(organizationProvisioningInvites.id, invite.id))

		await logInstanceAuditEvent({
			actorUserId: signUp.user.id,
			action: 'organizationProvisioningInvite.consumed',
			targetType: 'organizationProvisioningInvite',
			targetId: invite.id,
			// Sans l'adresse pour un essai : la demande est supprimée à 180 jours, le Registre jamais.
			description: `Organisation « ${organizationName} » créée via lien d'invitation (${isTrial ? 'Tier TRIAL' : invite.email}).`,
			// The consent given on the claim page, kept without a new column.
			metadata: isTrial ? { trialConsent: true } : null,
		})

		return c.json({ organizationId: organization.id })
	} catch (error) {
		// Roll back the just-created account so the invite stays consumable for a
		// retry (façon setup.ts/provision-org.ts) — never stamp `usedAt` on a
		// failed provisioning, and guard the delete's own failure so it can never
		// mask the original error.
		await db
			.delete(users)
			.where(eq(users.id, signUp.user.id))
			.catch(() => {})
		console.error('[org-invite] provisioning failed', error)
		return c.json({ error: 'PROVISION_FAILED' }, 500)
	}
})
