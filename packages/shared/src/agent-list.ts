// Reading Agents for instance administration: each with its creator,
// its Organizations and the last use of any of its keys. `routers/instance-agent.ts` holds
// the procedures.
import {
	agents,
	and,
	apiKeys,
	authMembers,
	db,
	desc,
	eq,
	inArray,
	operationMembers,
	organizations,
	users,
} from '@faufil/db'
import type { Agent, OrganizationRole } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

export async function listAgents(userId?: string): Promise<Agent[]> {
	const rows = await db
		.select({
			userId: agents.userId,
			name: users.name,
			createdByUserId: agents.createdByUserId,
			createdAt: agents.createdAt,
			disabledAt: agents.disabledAt,
		})
		.from(agents)
		.innerJoin(users, eq(users.id, agents.userId))
		.where(userId ? eq(agents.userId, userId) : undefined)
		.orderBy(desc(agents.createdAt))
	if (rows.length === 0) return []

	const agentIds = rows.map((row) => row.userId)
	const creatorIds = rows.flatMap((row) => row.createdByUserId ?? [])
	const [keys, memberships, operationRows, creators] = await Promise.all([
		db
			.select({ userId: apiKeys.referenceId, lastUsedAt: apiKeys.lastRequest })
			.from(apiKeys)
			.where(inArray(apiKeys.referenceId, agentIds)),
		db
			.select({
				userId: authMembers.userId,
				id: organizations.id,
				name: organizations.name,
				tag: organizations.tag,
				logoUrl: organizations.logoUrl,
				role: authMembers.organizationRole,
			})
			.from(authMembers)
			.innerJoin(
				organizations,
				eq(organizations.betterAuthOrganizationId, authMembers.organizationId),
			)
			.where(and(inArray(authMembers.userId, agentIds), eq(authMembers.membershipStatus, 'ACTIVE')))
			.orderBy(organizations.name),
		db
			.select({ userId: operationMembers.userId })
			.from(operationMembers)
			.where(inArray(operationMembers.userId, agentIds)),
		creatorIds.length === 0
			? []
			: db
					.select({ id: users.id, name: users.name })
					.from(users)
					.where(inArray(users.id, creatorIds)),
	])

	return rows.map((row) => ({
		userId: row.userId,
		name: row.name,
		createdByName: creators.find((creator) => creator.id === row.createdByUserId)?.name ?? null,
		createdAt: row.createdAt,
		lastUsedAt: keys.reduce<Date | null>(
			(last, key) =>
				key.userId === row.userId && key.lastUsedAt && (!last || key.lastUsedAt > last)
					? key.lastUsedAt
					: last,
			null,
		),
		organizations: memberships
			.filter((membership) => membership.userId === row.userId)
			// authMembers.organizationRole is a plain text column (same cast as instance-users.ts).
			.map(({ userId: _userId, role, ...organization }) => ({
				...organization,
				role: role as OrganizationRole,
			})),
		operationCount: operationRows.filter((operation) => operation.userId === row.userId).length,
		disabled: row.disabledAt !== null,
	}))
}

export async function getAgent(userId: string): Promise<Agent> {
	const [agent] = await listAgents(userId)
	if (!agent) throw new TRPCError({ code: 'NOT_FOUND' })
	return agent
}
