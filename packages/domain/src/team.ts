import { z } from 'zod'

// CONTEXT.md — Team: purely cosmetic grouping of Assets, no permissions of its own.
export const teamSchema = z.object({
	id: z.string().uuid(),
	name: z.string().min(1),
	operationId: z.string().uuid(),
	organizationId: z.string().uuid(),
	// Explicit catalog order, dense 0..n-1 within the Operation. Every
	// `list` returns rows already sorted by it, so a client that ignores the field
	// still shows the right order.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type Team = z.infer<typeof teamSchema>

export const createTeamInputSchema = z.object({
	name: z.string().min(1),
	operationId: z.string().uuid(),
	organizationId: z.string().uuid(),
})
export type CreateTeamInput = z.infer<typeof createTeamInputSchema>

export const updateTeamInputSchema = z.object({
	id: z.string().uuid(),
	name: z.string().min(1),
})
export type UpdateTeamInput = z.infer<typeof updateTeamInputSchema>

// The reorder payload: the complete ordered list of ids
// for one Operation, not a move instruction. Same contract as the Type catalogs.
export const reorderTeamsInputSchema = z.object({
	operationId: z.string().uuid(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderTeamsInput = z.infer<typeof reorderTeamsInputSchema>
