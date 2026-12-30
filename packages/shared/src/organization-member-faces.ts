// The faces next to an Organization's member count in the Organisations list: three active
// members at most, Agents left out, those with a photo first. One query for the whole instance,
// ranked per Organization in SQL, so it costs the same whatever the number of Organizations.
import { and, authMembers, db, eq, lte, not, sql, users } from '@faufil/db'
import { serverConfig } from '@faufil/domain'
import { z } from 'zod'

import { isAgentSql } from './instance-user-views'
import { profileImage } from './profile-image'

const MEMBER_FACES = 3

export const memberFaceSchema = z.object({
	id: z.string(),
	name: z.string(),
	image: z.string().nullable(),
})
export type MemberFace = z.infer<typeof memberFaceSchema>

// Keyed by the Better Auth organization id (`authMembers.organizationId`).
export async function memberFacesByBetterAuthOrganizationId(): Promise<Map<string, MemberFace[]>> {
	// A photo counts only when it is one of our uploads (`profileImage`): the ranking checks the
	// same address prefix, so an outside address does not pass ahead of a real photo.
	const ownUpload = `${serverConfig().apiBaseUrl}/api/uploads/files/%`
	const ranked = db
		.select({
			organizationId: authMembers.organizationId,
			id: users.id,
			name: users.name,
			image: users.image,
			rank: sql<number>`row_number() over (partition by ${authMembers.organizationId} order by coalesce(${users.image} like ${ownUpload}, false) desc, ${users.name}, ${users.id})`.as(
				'rank',
			),
		})
		.from(authMembers)
		.innerJoin(users, eq(users.id, authMembers.userId))
		.where(and(eq(authMembers.membershipStatus, 'ACTIVE'), not(isAgentSql())))
		.as('ranked')
	const rows = await db
		.select({
			organizationId: ranked.organizationId,
			id: ranked.id,
			name: ranked.name,
			image: ranked.image,
		})
		.from(ranked)
		.where(lte(ranked.rank, MEMBER_FACES))
		.orderBy(ranked.organizationId, ranked.rank)

	const faces = new Map<string, MemberFace[]>()
	for (const { organizationId, ...person } of rows) {
		const list = faces.get(organizationId) ?? []
		list.push({ ...person, name: person.name ?? '', image: profileImage(person.image) })
		faces.set(organizationId, list)
	}
	return faces
}
