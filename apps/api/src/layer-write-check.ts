// The layer import's checks for a person given by id, not by the request headers,
// so `/v1` runs them for an Application token's person as `/api/layer-import` does for a
// session. Admin and Éditeur write; any member reads.
import { and, db, eq, operationMembers } from '@faufil/db'

export async function memberRoleOf(userId: string, operationId: string) {
	const [member] = await db
		.select({ role: operationMembers.role })
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	return member?.role ?? null
}

export async function mayWriteLayers(userId: string, operationId: string): Promise<boolean> {
	const role = await memberRoleOf(userId, operationId)
	return role === 'ADMIN' || role === 'EDITOR'
}
