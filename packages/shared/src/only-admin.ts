import { agents, and, eq, operationMembers, operations } from '@faufil/db'
import { TRPCError } from '@trpc/server'

import type { Transaction } from './live-organization'

// The refusal to demote or remove the only human Admin, of an Operation
// or of an Organization. The app reads `data.onlyAdmin.scope` to say why.
export type OnlyAdminScope = 'operation' | 'organization'

export interface OnlyAdminCause {
	code: 'ONLY_ADMIN'
	scope: OnlyAdminScope
}

export function isOnlyAdminCause(cause: unknown): cause is OnlyAdminCause {
	const scope = (cause as { scope?: unknown } | null)?.scope
	return (
		typeof cause === 'object' &&
		cause !== null &&
		(cause as { code?: unknown }).code === 'ONLY_ADMIN' &&
		(scope === 'operation' || scope === 'organization')
	)
}

export function withOnlyAdmin<T extends { data: object }>(shape: T, cause: OnlyAdminCause): T {
	return { ...shape, data: { ...shape.data, onlyAdmin: { scope: cause.scope } } }
}

export function onlyAdminError(scope: OnlyAdminScope, message: string): TRPCError {
	const cause: OnlyAdminCause = { code: 'ONLY_ADMIN', scope }
	return new TRPCError({ code: 'CONFLICT', message, cause })
}

// Called in the transaction that takes the Admin role away from `userId` (a role
// change or a removal). The Operation row lock makes concurrent changes wait for
// each other, so two Admins demoting themselves at once can't both pass the count.
// An Agent never counts as an Admin, and demoting an Agent is never refused.
export async function assertOperationKeepsAdminTx(
	tx: Transaction,
	operationId: string,
	userId: string,
): Promise<void> {
	await tx
		.select({ id: operations.id })
		.from(operations)
		.where(eq(operations.id, operationId))
		.for('update')
	const admins = await tx
		.select({ userId: operationMembers.userId, agentUserId: agents.userId })
		.from(operationMembers)
		.leftJoin(agents, eq(agents.userId, operationMembers.userId))
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.role, 'ADMIN')))
	const humans = admins.filter((row) => row.agentUserId === null)
	if (!humans.some((row) => row.userId === userId)) return
	if (humans.length > 1) return
	throw onlyAdminError(
		'operation',
		'Cannot take the Admin role from the only Admin of this Operation.',
	)
}
