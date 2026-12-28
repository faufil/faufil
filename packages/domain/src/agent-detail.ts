import { z } from 'zod'

import { agentSchema } from './agent'
import { organizationRoleSchema } from './membership'
import { operationStatusSchema } from './operation'
import { operationRoleSchema } from './operation-membership'

// The Agent sheet in instance administration. `canManage` is true only when the
// viewer is Admin of that Organization (resp. Operation): an Instance Manager does not act
// inside Organizations as such. `role` of an Organization is null when
// the Agent is in one of its Operations without being a member of it. A group with a null
// `id` holds the Operations whose Organization has been dissolved.
export const agentDetailOperationSchema = z.object({
	id: z.string(),
	name: z.string(),
	status: operationStatusSchema,
	role: operationRoleSchema,
	canManage: z.boolean(),
})

export const agentDetailOrganizationSchema = z.object({
	id: z.string().nullable(),
	name: z.string().nullable(),
	role: organizationRoleSchema.nullable(),
	canManage: z.boolean(),
	operations: z.array(agentDetailOperationSchema),
})

export const agentDetailSchema = agentSchema.omit({ organizations: true }).extend({
	// The live key, null when it has been disabled. `lastFour` is null for an older key
	// (only its first characters were kept). `lastUsedAt` is this key's own,
	// the Agent's one above also counts keys replaced since.
	key: z
		.object({
			start: z.string().nullable(),
			lastFour: z.string().nullable(),
			createdAt: z.date(),
			lastUsedAt: z.date().nullable(),
		})
		.nullable(),
	organizations: z.array(agentDetailOrganizationSchema),
	recentLogEntries: z.array(
		z.object({
			id: z.string(),
			createdAt: z.date(),
			operationId: z.string(),
			operationName: z.string(),
			content: z.string(),
		}),
	),
	refusedCalls: z.array(
		z.object({ id: z.string(), createdAt: z.date(), path: z.string().nullable() }),
	),
})
export type AgentDetail = z.infer<typeof agentDetailSchema>

export const agentDetailInputSchema = z.object({ userId: z.string().min(1) })
