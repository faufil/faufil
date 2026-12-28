import { agents, and, authMembers, db, eq, inArray, organizations, users } from '@faufil/db'
import type { OrganizationRole } from '@faufil/domain'

// An Agent's technical address (`agent-<id>@agent.navis.invalid`) means nothing to a
// person. Member lists show instead who created it (Personnes) or its Organization Role
// (Participants).

// Agent user id → name of the Gestionnaire d'instance who created it (none once deleted).
export async function agentCreatorNames(agentUserIds: string[]): Promise<Map<string, string>> {
	if (agentUserIds.length === 0) return new Map()
	const rows = await db
		.select({ userId: agents.userId, name: users.name })
		.from(agents)
		.innerJoin(users, eq(users.id, agents.createdByUserId))
		.where(inArray(agents.userId, agentUserIds))
	return new Map(rows.map((row) => [row.userId, row.name]))
}

const roleKey = (userId: string, organizationId: string) => `${userId}:${organizationId}`

// Adds to each Operation member the Organization Role an Agent holds in the Organization it
// takes part for (null for a person).
export async function withAgentOrganizationRoles<
	T extends { userId: string; organizationId: string | null; isAgent: boolean },
>(members: T[]): Promise<(T & { agentOrganizationRole: OrganizationRole | null })[]> {
	const agentUserIds = members.filter((m) => m.isAgent).map((m) => m.userId)
	const roles = new Map<string, OrganizationRole>()
	if (agentUserIds.length > 0) {
		const rows = await db
			.select({
				userId: authMembers.userId,
				organizationId: organizations.id,
				role: authMembers.organizationRole,
			})
			.from(authMembers)
			.innerJoin(
				organizations,
				eq(organizations.betterAuthOrganizationId, authMembers.organizationId),
			)
			.where(
				and(inArray(authMembers.userId, agentUserIds), eq(authMembers.membershipStatus, 'ACTIVE')),
			)
		for (const row of rows) {
			roles.set(roleKey(row.userId, row.organizationId), row.role as OrganizationRole)
		}
	}
	return members.map((member) => ({
		...member,
		agentOrganizationRole:
			member.isAgent && member.organizationId !== null
				? (roles.get(roleKey(member.userId, member.organizationId)) ?? null)
				: null,
	}))
}
