import { z } from 'zod'

import { organizationRoleSchema } from './membership'

// An Agent is a non-human account an MCP client uses to read and act,
// with exactly the Organization and Operation Roles a person would have.

// `cause.code` of every FORBIDDEN that is refused BECAUSE the caller is an Agent
// (as opposed to an ordinary role refusal): those are written to the Instance Audit Log.
export const AGENT_NOT_PERMITTED = 'AGENT_NOT_PERMITTED'

// Routers closed to an Agent whatever its Roles: its account, API keys, Agent
// management and instance administration.
export const AGENT_CLOSED_ROUTERS = [
	'account',
	'session',
	'application',
	'instanceApiKey',
	'instanceApplication',
	'instanceAgent',
	'instanceAdmin',
	'organizationAgent',
] as const

// Each of these can grant a membership: an Agent gets one from an Admin, never by
// accepting an invitation or following a join link.
export const AGENT_CLOSED_PROCEDURES = [
	'organizationInvitation.accept',
	'operationInvitation.accept',
	'operationJoinLink.join',
] as const

export function isAgentClosedPath(path: string): boolean {
	const [routerName] = path.split('.')
	return (
		(AGENT_CLOSED_ROUTERS as readonly string[]).includes(routerName ?? '') ||
		(AGENT_CLOSED_PROCEDURES as readonly string[]).includes(path)
	)
}

export const agentIdInputSchema = z.object({ agentUserId: z.string().min(1) })

const agentNameSchema = z.string().trim().min(1).max(100)

export const createAgentInputSchema = z.object({ name: agentNameSchema })

export const renameAgentInputSchema = z.object({
	agentUserId: z.string().min(1),
	name: agentNameSchema,
})

export const agentSchema = z.object({
	userId: z.string(),
	name: z.string(),
	createdByName: z.string().nullable(),
	createdAt: z.date(),
	lastUsedAt: z.date().nullable(),
	// The Role in each Organization, and how many Operations it is in. The tag and logo draw
	// the Organization next to its name.
	organizations: z.array(
		z.object({
			id: z.string(),
			name: z.string(),
			tag: z.string(),
			logoUrl: z.string().nullable(),
			role: organizationRoleSchema,
		}),
	),
	operationCount: z.number().int(),
	disabled: z.boolean(),
})
export type Agent = z.infer<typeof agentSchema>

// The only moment the clear key exists.
export const agentWithKeySchema = agentSchema.extend({ key: z.string() })
export type AgentWithKey = z.infer<typeof agentWithKeySchema>

export const availableAgentSchema = z.object({ id: z.string(), name: z.string() })

export const addOrganizationAgentInputSchema = z.object({
	organizationId: z.string().uuid(),
	agentUserId: z.string().min(1),
	role: organizationRoleSchema,
})
