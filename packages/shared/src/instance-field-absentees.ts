// The Terrain page's search, for a person missing from « Trackers en service »: the accounts
// that match the search and have no Tracker in service, each with the reason. Before this, a
// phone could be connected and absent from the list without the page saying why.
//
// A read reserved to the Instance Manager, with no Journal and no position: nothing is written
// to the Registre d'instance.
import {
	and,
	asc,
	assignments,
	db,
	desc,
	eq,
	exists,
	ilike,
	inArray,
	isNull,
	not,
	operationMembers,
	type operationRoleEnum,
	type operationStatusEnum,
	operations,
	or,
	sql,
	users,
} from '@faufil/db'
import { z } from 'zod'

import { isAgentSql } from './instance-user-views'
import { personAccountSql } from './person-accounts'
import { profileImage } from './profile-image'

// Below three characters a search matches too many accounts to say anything.
export const FIELD_ABSENTEES_MIN_QUERY = 3
// One line per account, five at most: the search is narrowed, not paged.
export const FIELD_ABSENTEES_LIMIT = 5

export const fieldAbsenteesInputSchema = z.object({
	q: z.string().trim().min(FIELD_ABSENTEES_MIN_QUERY).max(100),
})

export const fieldAbsenceReasonSchema = z.enum([
	'observerWithoutAsset',
	'noAsset',
	'operationPreparing',
	'operationClosed',
	'noOperation',
])
export type FieldAbsenceReason = z.infer<typeof fieldAbsenceReasonSchema>

export const fieldAbsenteeSchema = z.object({
	userId: z.string(),
	name: z.string(),
	image: z.string().nullable(),
	reason: fieldAbsenceReasonSchema,
	// The Operation the reason is about; null for « Aucune Opération ».
	operation: z.object({ id: z.string(), name: z.string() }).nullable(),
})
export type FieldAbsentee = z.infer<typeof fieldAbsenteeSchema>

export type FieldMembership = {
	operationId: string
	operationName: string
	status: (typeof operationStatusEnum.enumValues)[number]
	role: (typeof operationRoleEnum.enumValues)[number]
}

// The first reason that applies, for an account with no Tracker in service. `memberships`
// comes most recent first: the Operation named is the most recent one the reason is about.
export function fieldAbsenceReason(
	memberships: readonly FieldMembership[],
): Pick<FieldAbsentee, 'reason' | 'operation'> {
	const rules: [FieldAbsenceReason, (m: FieldMembership) => boolean][] = [
		['observerWithoutAsset', (m) => m.status === 'ACTIVE' && m.role === 'OBSERVER'],
		['noAsset', (m) => m.status === 'ACTIVE'],
		['operationPreparing', (m) => m.status === 'PREPARING'],
		['operationClosed', (m) => m.status === 'CLOSED'],
	]
	for (const [reason, applies] of rules) {
		const found = memberships.find(applies)
		if (found) return { reason, operation: { id: found.operationId, name: found.operationName } }
	}
	return { reason: 'noOperation', operation: null }
}

// The same condition as a row of « Trackers en service »: an active assignment in an open
// Operation.
const hasTrackerInServiceSql = () =>
	exists(
		db
			.select({ one: sql`1` })
			.from(assignments)
			.innerJoin(operations, eq(operations.id, assignments.operationId))
			.where(
				and(
					eq(assignments.userId, users.id),
					isNull(assignments.endedAt),
					eq(operations.status, 'ACTIVE'),
				),
			),
	)

export async function searchFieldAbsentees(q: string): Promise<FieldAbsentee[]> {
	const accounts = await db
		.select({ userId: users.id, name: users.name, image: users.image })
		.from(users)
		.where(
			and(
				personAccountSql(),
				not(isAgentSql()),
				or(ilike(users.name, `%${q}%`), ilike(users.email, `%${q}%`)),
				not(hasTrackerInServiceSql()),
			),
		)
		.orderBy(asc(users.name), asc(users.id))
		.limit(FIELD_ABSENTEES_LIMIT)
	if (accounts.length === 0) return []

	const memberships = await db
		.select({
			userId: operationMembers.userId,
			operationId: operations.id,
			operationName: operations.name,
			status: operations.status,
			role: operationMembers.role,
		})
		.from(operationMembers)
		.innerJoin(operations, eq(operations.id, operationMembers.operationId))
		.where(
			inArray(
				operationMembers.userId,
				accounts.map((account) => account.userId),
			),
		)
		.orderBy(desc(operations.createdAt), desc(operations.id))

	return accounts.map((account) => ({
		userId: account.userId,
		name: account.name,
		image: profileImage(account.image),
		...fieldAbsenceReason(memberships.filter((m) => m.userId === account.userId)),
	}))
}
