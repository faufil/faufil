import { z } from 'zod'

import { activityChoiceSchema } from './activity'
import { organizationTierSchema } from './organization'

export { organizationTagBase, organizationTagCandidate } from './organization-tag'

// The self-service replacement for `provision:org`: a single-use, expiring token carrying the
// Tier. The tester gives their Organization's name, their name and password (the tag is
// derived), and lands ADMIN of a new Organization, never Instance Manager.

// The four states of the "état calculé (en attente / consommée / expirée /
// révoquée)" — deliberately NOT a DB column: it's derived from `usedAt`/`revokedAt`/`expiresAt` at
// read time, same precedent as operationJoinLink (no persisted status, computed from `revokedAt`
// alone) and organizationInvitation's own status/expiresAt combination. `used` wins over `revoked`
// wins over `expired`: a consumed invite stays "consommée" even if it would otherwise read as
// expired or was revoked after the fact (moot, but keeps the priority unambiguous), and an explicit
// revoke is more informative to an operator than a silent expiry once both are true.
export const organizationProvisioningInviteStatusSchema = z.enum([
	'pending',
	'used',
	'expired',
	'revoked',
])
export type OrganizationProvisioningInviteStatus = z.infer<
	typeof organizationProvisioningInviteStatusSchema
>

export function resolveOrganizationProvisioningInviteStatus(
	invite: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date },
	now: Date,
): OrganizationProvisioningInviteStatus {
	if (invite.usedAt) return 'used'
	if (invite.revokedAt) return 'revoked'
	if (invite.expiresAt <= now) return 'expired'
	return 'pending'
}

export const organizationProvisioningInviteSchema = z.object({
	id: z.string().uuid(),
	email: z.string().email(),
	tier: organizationTierSchema,
	expiresAt: z.date(),
	usedAt: z.date().nullable(),
	revokedAt: z.date().nullable(),
	organizationId: z.string().uuid().nullable(),
	createdBy: z.string().nullable(),
	createdByEmail: z.string().nullable(),
	createdByName: z.string().nullable(), // « Envoyée par », and below the Organization created
	organizationName: z.string().nullable(),
	organizationTag: z.string().nullable(),
	organizationLogoUrl: z.string().nullable(),
	status: organizationProvisioningInviteStatusSchema,
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type OrganizationProvisioningInvite = z.infer<typeof organizationProvisioningInviteSchema>

export const DEFAULT_ORGANIZATION_PROVISIONING_INVITE_EXPIRY_DAYS = 14

export const createOrganizationProvisioningInviteInputSchema = z.object({
	email: z.string().email(),
	tier: organizationTierSchema,
	expiresInDays: z.number().int().positive().optional(),
	sendEmail: z.boolean().optional(), // Mail the claim link (absent: operator copies it)
	locale: z.enum(['fr', 'en']).optional(), // Language of that email (absent: fr)
})
export type CreateOrganizationProvisioningInviteInput = z.infer<
	typeof createOrganizationProvisioningInviteInputSchema
>

// The claim page's public GET (`apps/api/src/org-invite.ts`) — deliberately
// narrow: only what the claim screen needs to render before any consent
// gesture, never the full row.
export const organizationProvisioningInviteClaimInfoSchema = z.object({
	email: z.string().email(),
	tier: organizationTierSchema,
})
export type OrganizationProvisioningInviteClaimInfo = z.infer<
	typeof organizationProvisioningInviteClaimInfoSchema
>

// Password: 8 chars, Better Auth's default. No `tier`: the route
// only reads the invite's own. `tag` is optional, derived
// from the name when absent (`organizationTagBase`); `trialConsent` is required
// for a `TRIAL` invite, checked by the route against the invite's Tier.
export const acceptOrganizationProvisioningInviteInputSchema = activityChoiceSchema.extend({
	organizationName: z.string().trim().min(1),
	tag: z.string().trim().min(1).optional(),
	adminName: z.string().trim().min(1),
	password: z.string().min(8),
	trialConsent: z.boolean().optional(),
})
export type AcceptOrganizationProvisioningInviteInput = z.infer<
	typeof acceptOrganizationProvisioningInviteInputSchema
>
