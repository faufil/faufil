import { z } from 'zod'

import { organizationRoleSchema } from './membership'
import { invitationStatusSchema } from './operation-membership'

// Pending invitation to join an Organization directly — same consent/shell-account
// pattern as operationInvitationSchema (see CONTEXT.md's User entry),
// applied one level up. An `authMembers` row is only ever created on explicit
// acceptance, never here.
export const organizationInvitationSchema = z.object({
	id: z.string().uuid(),
	organizationId: z.string().uuid(),
	email: z.string().email(),
	role: organizationRoleSchema,
	status: invitationStatusSchema,
	expiresAt: z.date(),
	invitedBy: z.string().nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type OrganizationInvitation = z.infer<typeof organizationInvitationSchema>

export const createOrganizationInvitationInputSchema = z.object({
	organizationId: z.string().uuid(),
	email: z.string().email(),
	role: organizationRoleSchema,
})
export type CreateOrganizationInvitationInput = z.infer<
	typeof createOrganizationInvitationInputSchema
>
