// The Organisations of each person in the instance-wide User directory (« Organisations »
// column): how many they are an active member of, and the name and logo of the first ten. One
// query for the whole page, whatever the number of rows.
import { and, asc, authMembers, db, eq, inArray, organizations } from '@faufil/db'
import { z } from 'zod'

// At most this many are sent; past it, the hover list ends on how many are left.
export const LISTED_USER_ORGANIZATIONS = 10

export const userOrganizationSchema = z.object({
	id: z.string(),
	name: z.string(),
	tag: z.string(),
	logoUrl: z.string().nullable(),
})
export type UserOrganization = z.infer<typeof userOrganizationSchema>

export interface OrganizationsOfUser {
	count: number
	// The first LISTED_USER_ORGANIZATIONS, by name.
	shown: UserOrganization[]
}

export async function organizationsByUserId(
	userIds: string[],
): Promise<Map<string, OrganizationsOfUser>> {
	if (userIds.length === 0) return new Map()
	const rows = await db
		.select({
			userId: authMembers.userId,
			id: organizations.id,
			name: organizations.name,
			tag: organizations.tag,
			logoUrl: organizations.logoUrl,
		})
		.from(authMembers)
		.innerJoin(
			organizations,
			eq(organizations.betterAuthOrganizationId, authMembers.organizationId),
		)
		.where(and(inArray(authMembers.userId, userIds), eq(authMembers.membershipStatus, 'ACTIVE')))
		.orderBy(asc(organizations.name), asc(organizations.id))

	const byUser = new Map<string, UserOrganization[]>()
	for (const { userId, ...organization } of rows) {
		byUser.set(userId, [...(byUser.get(userId) ?? []), organization])
	}
	return new Map(
		[...byUser].map(([userId, list]) => [
			userId,
			{ count: list.length, shown: list.slice(0, LISTED_USER_ORGANIZATIONS) },
		]),
	)
}
