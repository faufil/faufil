import { and, asc, db, eq, inArray, operationMembers, operations } from '@faufil/db'

type OperationRef = { id: string; name: string }

// The Personnes page's "Opérations" column: adds to each member the Operations
// this Organization owns where they are a Participant, by name.
export async function withParticipatedOperations<T extends { userId: string }>(
	organizationId: string,
	members: T[],
): Promise<(T & { operations: OperationRef[] })[]> {
	const byUser = new Map<string, OperationRef[]>()
	if (members.length > 0) {
		const rows = await db
			.select({ userId: operationMembers.userId, id: operations.id, name: operations.name })
			.from(operationMembers)
			.innerJoin(operations, eq(operations.id, operationMembers.operationId))
			.where(
				and(
					eq(operations.owningOrganizationId, organizationId),
					inArray(
						operationMembers.userId,
						members.map((member) => member.userId),
					),
				),
			)
			.orderBy(asc(operations.name), asc(operations.id))
		for (const { userId, ...operation } of rows) {
			byUser.set(userId, [...(byUser.get(userId) ?? []), operation])
		}
	}
	return members.map((member) => ({ ...member, operations: byUser.get(member.userId) ?? [] }))
}
