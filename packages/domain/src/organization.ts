import { z } from 'zod'

import { activityChoiceSchema } from './activity'
import { requireUpdateFields } from './update-input'

// CONTEXT.md — Organization: root entity, carries a Tier gating paid features.
export const organizationTierSchema = z.enum(['FREE', 'PAID', 'TRIAL'])
export type OrganizationTier = z.infer<typeof organizationTierSchema>

export const organizationSchema = z.object({
	id: z.string().uuid(),
	betterAuthOrganizationId: z.string(),
	name: z.string().min(1),
	tag: z.string().min(1),
	logoUrl: z.string().url().nullable(),
	tier: organizationTierSchema,
	// The first Politique d'Organisation: the App
	// Terrain application lock's re-lock delay. `null` = disabled, `0` = immediate
	// re-lock on backgrounding, `n` = delay in seconds. Read by any Organization
	// member (CONTEXT.md — Politique d'Organisation); write is gated to Admin only,
	// see `organization.updateAppLockPolicy`.
	appLockDelaySeconds: z.number().int().min(0).nullable(),
	// The History retention window, in days, before automatic
	// anonymization. `null` means "no override" — the 180-day default applies
	// (DEFAULT_RETENTION_WINDOW_DAYS, retention-policy.ts), not "disabled": retention itself isn't
	// optional, only its length is. Read by any Organization member; write is gated to Admin only,
	// see `organization.updateRetentionPolicy`.
	retentionWindowDays: z.number().int().min(0).nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type Organization = z.infer<typeof organizationSchema>

export const createOrganizationInputSchema = activityChoiceSchema.extend({
	name: z.string().trim().min(1),
	tag: z.string().min(1),
	logoUrl: z.string().url().optional(),
	tier: organizationTierSchema.optional(),
})
export type CreateOrganizationInput = z.infer<typeof createOrganizationInputSchema>

// `tier` is deliberately absent here (unlike createOrganizationInputSchema): it's a
// commercial entitlement, not a caller-editable Organization field, and an Editor/Admin has no
// business raising their own Organization to PAID through a plain rename/rebrand mutation. Zod's
// default `strip` behavior means a client that sends `tier` anyway (bypassing its own types) has it
// silently dropped before it ever reaches the handler.
export const updateOrganizationInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().trim().min(1).optional(),
		tag: z.string().min(1).optional(),
		logoUrl: z.string().url().nullable().optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationInputSchema>

// Admin-only write, narrower than `updateOrganizationInputSchema`'s
// EDITOR/ADMIN gate, hence its own procedure/input rather than folding into `update`.
export const updateAppLockPolicyInputSchema = z.object({
	id: z.string().uuid(),
	appLockDelaySeconds: z.number().int().min(0).nullable(),
})
export type UpdateAppLockPolicyInput = z.infer<typeof updateAppLockPolicyInputSchema>

// The retention window's bounds, default and inputs.
export * from './retention-policy'
export * from './organization-block'

// `organization.delete` refuses while an Alerte is open or a Sortie en solo is
// active on one of its Moyens. Shared: the server throws it, the App Coordination names it.
export const ORGANIZATION_DELETION_BLOCKED_BY_SAFETY = 'SAFETY_FOLLOW_UP_IN_PROGRESS'
