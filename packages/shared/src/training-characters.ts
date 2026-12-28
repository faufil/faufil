// A Personnage is a User account that lives in one training
// Operation. It is not a person of the instance, and it goes with its Operation.
import {
	db,
	eq,
	exists,
	inArray,
	not,
	operations,
	sql,
	trainingCharacters,
	trainingOperations,
	users,
} from '@faufil/db'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Every count and list of Users leaves the Personnages out.
export const notTrainingCharacterSql = () =>
	not(
		exists(
			db
				.select({ one: sql`1` })
				.from(trainingCharacters)
				.where(eq(trainingCharacters.userId, users.id)),
		),
	)

// Read before the Operation is deleted: the cascade takes `training_characters` with it.
export async function trainingCharacterUserIds(
	tx: Transaction,
	operationId: string,
): Promise<string[]> {
	const rows = await tx
		.select({ userId: trainingCharacters.userId })
		.from(trainingCharacters)
		.where(eq(trainingCharacters.operationId, operationId))
	return rows.map((row) => row.userId)
}

export async function deleteTrainingCharacterAccounts(
	tx: Transaction,
	userIds: string[],
): Promise<void> {
	if (userIds.length > 0) await tx.delete(users).where(inArray(users.id, userIds))
}

// The training Operations an Organization owns, shared or not.
export async function ownedTrainingOperationIds(
	tx: Transaction,
	organizationId: string,
): Promise<Set<string>> {
	const rows = await tx
		.select({ id: trainingOperations.operationId })
		.from(trainingOperations)
		.innerJoin(operations, eq(operations.id, trainingOperations.operationId))
		.where(eq(operations.owningOrganizationId, organizationId))
	return new Set(rows.map((row) => row.id))
}
