import { z } from 'zod'

import { operationTypeSchema } from './operation'

// Operation Role, independent of Organization Role. One per
// (User, Operation) pair, stored on Faufil's own `operation_members` table (not
// a Better Auth plugin model).
// `ACTEUR` (onboarding terrain): a fifth Operation Role selectable
// everywhere a role is chosen. Its *permissions* (Membre parity) live below; this
// schema only makes the value valid. Scoped to a reference Organization like
// EDITOR/MEMBER (the `.refine`s below require `organizationId` for it).
export const operationRoleSchema = z.enum(['ADMIN', 'EDITOR', 'MEMBER', 'OBSERVER', 'ACTEUR'])
export type OperationRole = z.infer<typeof operationRoleSchema>

// ACTEUR has full MEMBER parity on every field-facing Operation-Role
// gate. This predicate is the single source of truth for "does this role carry
// at least a Membre's field capabilities" — the allow-list gates add 'ACTEUR'
// alongside 'MEMBER' directly, while the door-resolving gates (POI self-assign /
// creation, which branch on `role === 'MEMBER'`) use this so a new such gate
// can't grant MEMBER but silently forget ACTEUR.
export function isMemberLevelOperationRole(role: OperationRole | null | undefined): boolean {
	return role === 'MEMBER' || role === 'ACTEUR'
}

export const operationMemberSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	userId: z.string(),
	// The "reference organization" this role's Éditeur/Membre scope applies to
	// (§2.3.2) — null for Admin/Observateur, who aren't scoped to one org.
	organizationId: z.string().uuid().nullable(),
	role: operationRoleSchema,
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type OperationMember = z.infer<typeof operationMemberSchema>

// Pending invitation to join an Operation. An `operationMember` row
// is only ever created on explicit acceptance, never here (consent
// requirement) — see docs/adr/0032-operation-invitation-consent-and-shell-accounts.md.
export const invitationStatusSchema = z.enum([
	'PENDING',
	'ACCEPTED',
	'DECLINED',
	'EXPIRED',
	'CANCELLED',
])
export type InvitationStatus = z.infer<typeof invitationStatusSchema>

export const operationInvitationSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	email: z.string().email(),
	role: operationRoleSchema,
	organizationId: z.string().uuid().nullable(),
	attachToOrganization: z.boolean(),
	status: invitationStatusSchema,
	expiresAt: z.date(),
	invitedBy: z.string().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type OperationInvitation = z.infer<typeof operationInvitationSchema>

// `organizationId` is required for EDITOR/MEMBER (their scope, §2.3.2), optional for
// ADMIN/OBSERVER: one rule for the tRPC input and the form resolver alike.
export const createOperationInvitationInputSchema = z
	.object({
		operationId: z.string().uuid(),
		email: z.string().email(),
		role: operationRoleSchema,
		organizationId: z.string().uuid().optional(),
		attachToOrganization: z.boolean().optional(),
	})
	.refine((data) => data.role === 'ADMIN' || data.role === 'OBSERVER' || !!data.organizationId, {
		message: 'organizationId is required for EDITOR/MEMBER roles',
		path: ['organizationId'],
	})
export type CreateOperationInvitationInput = z.infer<typeof createOperationInvitationInputSchema>
// The error when the invitation email does not leave; the App PC recognizes it.
export const INVITATION_EMAIL_FAILED_MESSAGE = "l'e-mail d'invitation n'est pas parti"

// Reusable, revocable QR-code join link. Role is capped below ADMIN at
// the type level, on both the input *and* output side (unlike
// operationInvitationSchema's `role`, which reuses the full operationRoleSchema
// throughout, since an invitation can legitimately carry ADMIN) — also enforced
// by the DB CHECK constraint (operation_join_links_role_never_admin_check), so a
// malformed/bypassed client payload is still rejected server-side, even if it gets past
// this Zod shape.
export const joinLinkRoleSchema = z.enum(['EDITOR', 'MEMBER', 'OBSERVER', 'ACTEUR'])
export type JoinLinkRole = z.infer<typeof joinLinkRoleSchema>

export const operationJoinLinkSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	organizationId: z.string().uuid().nullable(),
	role: joinLinkRoleSchema,
	attachToOrganization: z.boolean(),
	revokedAt: z.date().nullable(),
	createdBy: z.string().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type OperationJoinLink = z.infer<typeof operationJoinLinkSchema>

// Same "organizationId required for EDITOR/MEMBER, optional for OBSERVER" rule as
// createOperationInvitationInputSchema above — ADMIN never appears here since
// joinLinkRoleSchema already excludes it.
export const createOperationJoinLinkInputSchema = z
	.object({
		operationId: z.string().uuid(),
		role: joinLinkRoleSchema,
		organizationId: z.string().uuid().optional(),
		attachToOrganization: z.boolean().optional(),
	})
	.refine((data) => data.role === 'OBSERVER' || !!data.organizationId, {
		message: 'organizationId is required for EDITOR/MEMBER roles',
		path: ['organizationId'],
	})
export type CreateOperationJoinLinkInput = z.infer<typeof createOperationJoinLinkInputSchema>

// The public read-only link for a demo Operation. `operationType` is
// the row's own snapshot of `operations.type` at generation time (see the schema
// comment on `operationPublicLinks` in @faufil/db, packages/db/src/schema/organization.ts)
// — surfaced here so a client can tell a TRAINING link (which carries a `secret`)
// from a REAL one (always null) without a second round trip.
// `secretHash` is deliberately absent from this schema — it must never leave the
// server (see operationPublicLinkRouter.list's own comment).
export const operationPublicLinkSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	label: z.string().min(1),
	// Plaintext, only ever non-null on a TRAINING-snapshotted link (DB CHECK
	// `operation_public_links_secret_training_only` enforces this even against a
	// direct insert), so "an Admin can re-copy a prospect's
	// link later".
	secret: z.string().nullable(),
	serviceUserId: z.string(),
	revokedAt: z.date().nullable(),
	viewCount: z.number().int().nonnegative(),
	lastViewedAt: z.date().nullable(),
	createdBy: z.string().nullable(),
	operationType: operationTypeSchema,
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type OperationPublicLink = z.infer<typeof operationPublicLinkSchema>

// `create` is TRAINING-only (`requireTrainingOperationAdminScope`, @faufil/shared) —
// no `role`/`organizationId` to pick, unlike a Join Link: every visitor shares the
// one OBSERVER service account this router provisions.
export const createOperationPublicLinkInputSchema = z.object({
	operationId: z.string().uuid(),
	label: z.string().min(1),
})
export type CreateOperationPublicLinkInput = z.infer<typeof createOperationPublicLinkInputSchema>
