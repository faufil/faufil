// The accounts that count as people. A Personnage is not one, nor
// the service account of a public link, live or cut. The link row says which
// account is a service account, never the address: older ones end in `navis.invalid`.
import {
	and,
	count,
	db,
	eq,
	exists,
	inArray,
	not,
	operationMembers,
	operationPublicLinks,
	sql,
	users,
} from '@faufil/db'

import { notTrainingCharacterSql } from './training-characters'

export const notPublicLinkServiceAccountSql = (userId: Parameters<typeof eq>[0]) =>
	not(
		exists(
			db
				.select({ one: sql`1` })
				.from(operationPublicLinks)
				.where(eq(operationPublicLinks.serviceUserId, userId)),
		),
	)

// Every count and list of Users goes through this.
export const personAccountSql = () =>
	and(notTrainingCharacterSql(), notPublicLinkServiceAccountSql(users.id))

// People per Operation, for the Operation cards and the instance list.
export const countPeopleByOperation = (operationIds: string[]) =>
	db
		.select({ operationId: operationMembers.operationId, value: count() })
		.from(operationMembers)
		.where(
			and(
				inArray(operationMembers.operationId, operationIds),
				notPublicLinkServiceAccountSql(operationMembers.userId),
			),
		)
		.groupBy(operationMembers.operationId)
