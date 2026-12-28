// What the Agent sheet in instance administration shows: where the Agent has
// access and with which Role, its live key, and what it did lately. This file owns the
// queries; `routers/instance-agent.ts` the `requireInstanceManager` + audit + wiring
// (same split as instance-users.ts).
import {
	and,
	apiKeyLastFour,
	apiKeys,
	authMembers,
	db,
	desc,
	eq,
	inArray,
	instanceAuditLog,
	logEntries,
	operationMembers,
	operations,
	organizations,
} from '@faufil/db'
import type { AgentDetail, OperationRole, OperationStatus, OrganizationRole } from '@faufil/domain'

export const AGENT_DETAIL_RECENT_LIMIT = 20

type AgentAccess = AgentDetail['organizations']

interface OrganizationMembership {
	id: string
	name: string
	role: OrganizationRole
}

interface OperationMembership {
	id: string
	name: string
	status: OperationStatus
	role: OperationRole
	organizationId: string | null
	organizationName: string | null
}

async function organizationMembershipsOf(userId: string): Promise<OrganizationMembership[]> {
	const rows = await db
		.select({
			id: organizations.id,
			name: organizations.name,
			role: authMembers.organizationRole,
		})
		.from(authMembers)
		.innerJoin(
			organizations,
			eq(organizations.betterAuthOrganizationId, authMembers.organizationId),
		)
		.where(and(eq(authMembers.userId, userId), eq(authMembers.membershipStatus, 'ACTIVE')))
		.orderBy(organizations.name)
	// authMembers.organizationRole is a plain text column (same cast as instance-users.ts).
	return rows.map((row) => ({ ...row, role: row.role as OrganizationRole }))
}

// An Operation sits under the Organization the Agent was added through, or the one that
// owns it when that is unknown.
async function operationMembershipsOf(userId: string): Promise<OperationMembership[]> {
	const rows = await db
		.select({
			id: operations.id,
			name: operations.name,
			status: operations.status,
			role: operationMembers.role,
			memberOrganizationId: operationMembers.organizationId,
			owningOrganizationId: operations.owningOrganizationId,
		})
		.from(operationMembers)
		.innerJoin(operations, eq(operations.id, operationMembers.operationId))
		.where(eq(operationMembers.userId, userId))
		.orderBy(operations.name)
	const organizationIds = rows.flatMap(
		(row) => row.memberOrganizationId ?? row.owningOrganizationId ?? [],
	)
	const names =
		organizationIds.length === 0
			? []
			: await db
					.select({ id: organizations.id, name: organizations.name })
					.from(organizations)
					.where(inArray(organizations.id, organizationIds))
	return rows.map((row) => {
		const organizationId = row.memberOrganizationId ?? row.owningOrganizationId
		return {
			id: row.id,
			name: row.name,
			status: row.status,
			role: row.role as OperationRole,
			organizationId,
			organizationName: names.find((org) => org.id === organizationId)?.name ?? null,
		}
	})
}

// The Organizations and Operations where the viewer is Admin, for `canManage`.
async function adminScopesOf(viewerUserId: string): Promise<{
	organizationIds: Set<string>
	operationIds: Set<string>
}> {
	const [orgs, ops] = await Promise.all([
		organizationMembershipsOf(viewerUserId),
		db
			.select({ id: operationMembers.operationId })
			.from(operationMembers)
			.where(and(eq(operationMembers.userId, viewerUserId), eq(operationMembers.role, 'ADMIN'))),
	])
	return {
		organizationIds: new Set(orgs.filter((org) => org.role === 'ADMIN').map((org) => org.id)),
		operationIds: new Set(ops.map((op) => op.id)),
	}
}

export async function findAgentAccess(
	agentUserId: string,
	viewerUserId: string,
): Promise<AgentAccess> {
	const [memberships, operationRows, admin] = await Promise.all([
		organizationMembershipsOf(agentUserId),
		operationMembershipsOf(agentUserId),
		adminScopesOf(viewerUserId),
	])
	const group = (id: string, name: string, role: OrganizationRole | null) => ({
		id,
		name,
		role,
		canManage: admin.organizationIds.has(id),
		operations: [] as AgentAccess[number]['operations'],
	})
	const groups: AgentAccess = memberships.map((org) => group(org.id, org.name, org.role))
	const orphans: AgentAccess[number]['operations'] = []
	for (const op of operationRows) {
		const operation = {
			id: op.id,
			name: op.name,
			status: op.status,
			role: op.role,
			canManage: admin.operationIds.has(op.id),
		}
		const organizationId = op.organizationId
		let target = groups.find((org) => org.id === organizationId)
		if (!target && organizationId && op.organizationName) {
			target = group(organizationId, op.organizationName, null)
			groups.push(target)
		}
		if (target) target.operations.push(operation)
		else orphans.push(operation)
	}
	// An Operation whose Organization has been dissolved still shows.
	if (orphans.length > 0) {
		groups.push({ id: null, name: null, role: null, canManage: false, operations: orphans })
	}
	return groups
}

export async function findAgentLiveKey(agentUserId: string): Promise<AgentDetail['key']> {
	const [key] = await db
		.select({
			start: apiKeys.start,
			metadata: apiKeys.metadata,
			createdAt: apiKeys.createdAt,
			lastUsedAt: apiKeys.lastRequest,
		})
		.from(apiKeys)
		.where(and(eq(apiKeys.referenceId, agentUserId), eq(apiKeys.enabled, true)))
		.orderBy(desc(apiKeys.createdAt))
		.limit(1)
	if (!key) return null
	return {
		start: key.start,
		lastFour: apiKeyLastFour(key.metadata),
		createdAt: key.createdAt,
		lastUsedAt: key.lastUsedAt,
	}
}

// The Agent's own Journal entries, newest first, across every Operation.
export async function listAgentRecentLogEntries(
	agentUserId: string,
): Promise<AgentDetail['recentLogEntries']> {
	return db
		.select({
			id: logEntries.id,
			createdAt: logEntries.createdAt,
			operationId: logEntries.operationId,
			operationName: operations.name,
			content: logEntries.content,
		})
		.from(logEntries)
		.innerJoin(operations, eq(operations.id, logEntries.operationId))
		.where(eq(logEntries.authorId, agentUserId))
		.orderBy(desc(logEntries.createdAt), desc(logEntries.id))
		.limit(AGENT_DETAIL_RECENT_LIMIT)
}

// An Agent's refused calls are written as `agent.call.refused` (apps/api
// api-key-context.ts): `apiKey.call.failed` is for instance API keys only.
export async function listAgentRefusedCalls(
	agentUserId: string,
): Promise<AgentDetail['refusedCalls']> {
	const rows = await db
		.select({
			id: instanceAuditLog.id,
			createdAt: instanceAuditLog.createdAt,
			metadata: instanceAuditLog.metadata,
		})
		.from(instanceAuditLog)
		.where(
			and(
				eq(instanceAuditLog.action, 'agent.call.refused'),
				eq(instanceAuditLog.targetId, agentUserId),
			),
		)
		.orderBy(desc(instanceAuditLog.createdAt), desc(instanceAuditLog.id))
		.limit(AGENT_DETAIL_RECENT_LIMIT)
	return rows.map((row) => {
		const path = (row.metadata as { path?: unknown } | null)?.path
		return { id: row.id, createdAt: row.createdAt, path: typeof path === 'string' ? path : null }
	})
}
