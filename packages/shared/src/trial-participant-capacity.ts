// Une Opération d'une Organisation `TRIAL` compte 25 personnes au plus
// (suivies ou suivables : les Observateurs, lien public compris, ne comptent pas).
// Garde unique, appelée avant chaque insertion dans l'Opération.
import {
	and,
	count,
	db,
	eq,
	gt,
	ne,
	operationInvitations,
	operationMembers,
	operations,
	sql,
	users,
} from '@faufil/db'

import { TRIAL_MAX_PARTICIPANTS, TRIAL_PARTICIPANT_LIMIT_MESSAGE } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { getOrganizationTier } from './operation-planned-end'

export interface TrialParticipantCapacityOptions {
	// Role the person would take; an `OBSERVER` is never counted nor limited.
	role: string
	// The person entering: their own pending invitations are not counted twice.
	userId?: string
	// Join and accept leave an existing member's role as it is, so they add nobody.
	keepsExistingRole?: boolean
	// Inviting this address: a pending invitation to it is re-sent, not a new person.
	email?: string
}

export async function assertTrialParticipantCapacity(
	operationId: string,
	options: TrialParticipantCapacityOptions,
): Promise<void> {
	if (options.role === 'OBSERVER') return
	const [operation] = await db
		.select({ owningOrganizationId: operations.owningOrganizationId })
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation?.owningOrganizationId) return
	if ((await getOrganizationTier(operation.owningOrganizationId)) !== 'TRIAL') return

	let email = options.email?.toLowerCase()
	if (options.userId) {
		const [person] = await db
			.select({ email: users.email, role: operationMembers.role })
			.from(users)
			.leftJoin(
				operationMembers,
				and(eq(operationMembers.userId, users.id), eq(operationMembers.operationId, operationId)),
			)
			.where(eq(users.id, options.userId))
		// Already counted, unless an observer being promoted to a counted role.
		if (person?.role && (options.keepsExistingRole || person.role !== 'OBSERVER')) return
		email = person?.email.toLowerCase()
	}

	const [members] = await db
		.select({ n: count() })
		.from(operationMembers)
		.where(
			and(eq(operationMembers.operationId, operationId), ne(operationMembers.role, 'OBSERVER')),
		)
	const [pending] = await db
		.select({ n: count() })
		.from(operationInvitations)
		.where(
			and(
				eq(operationInvitations.operationId, operationId),
				eq(operationInvitations.status, 'PENDING'),
				gt(operationInvitations.expiresAt, new Date()),
				ne(operationInvitations.role, 'OBSERVER'),
				email ? ne(sql`lower(${operationInvitations.email})`, email) : undefined,
			),
		)
	if ((members?.n ?? 0) + (pending?.n ?? 0) + 1 > TRIAL_MAX_PARTICIPANTS) {
		throw new TRPCError({ code: 'FORBIDDEN', message: TRIAL_PARTICIPANT_LIMIT_MESSAGE })
	}
}
