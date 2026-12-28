import { z } from 'zod'

// Organization Role, independent of Operation Role. One per
// (User, Organization) pair, stored on Better Auth's `auth_members` table.
export const organizationRoleSchema = z.enum(['ADMIN', 'EDITOR', 'MEMBER'])
export type OrganizationRole = z.infer<typeof organizationRoleSchema>

export const membershipStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'REMOVED'])
export type MembershipStatus = z.infer<typeof membershipStatusSchema>

// A row from Better Auth's `auth_members` table, joined with the user's
// name/email — what organizationMember.list returns (see
// packages/shared/src/routers/organization-member.ts).
export const organizationMemberSchema = z.object({
	id: z.string(),
	organizationId: z.string().uuid(),
	userId: z.string(),
	userEmail: z.string(),
	userName: z.string(),
	userImage: z.string().nullable(), // Our own upload, or null
	role: organizationRoleSchema,
	membershipStatus: membershipStatusSchema,
	createdAt: z.date(),
	// An Agent account, badged wherever members are listed.
	isAgent: z.boolean(),
	// An Agent's creator, shown in place of its technical address. Null for a person,
	// or once the creator's account is gone.
	agentCreatedByName: z.string().nullable(),
	// Operations this Organization owns where the person is a Participant, by name.
	operations: z.array(z.object({ id: z.string().uuid(), name: z.string() })),
})
export type OrganizationMember = z.infer<typeof organizationMemberSchema>
