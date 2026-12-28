import { and, authMembers, db, eq, operationMembers, users } from '@faufil/db'
import { type OperationRole, generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { insertReturning } from './db-helpers'
import { findLiveOrganization } from './live-organization'
import { acceptPendingInvitationsTx } from './operation-join'
import { findOperationMember } from './operation-member-lookup'
import { requireCanManageOperationMember } from './operation-member-permission'
import { logSystemEvent } from './system-journal'
import { assertTrialParticipantCapacity } from './trial-participant-capacity'
import type { Context } from './trpc-context'

export interface AddExistingMemberInput {
	operationId: string
	userId: string
	role?: OperationRole
}

// Pilotage's « Ajouter »: the one exception to consent, scoped to
// members of the *caller's own* Organization. That Organization is never a client
// input, so there is no "which Organization" check to bypass. The adder picks the
// role, Member by default; only an Admin may grant Admin.
export async function addExistingOperationMember(
	session: NonNullable<Context['session']>,
	input: AddExistingMemberInput,
) {
	const { operationId, userId } = input
	const role = input.role ?? 'MEMBER'
	const caller = await findOperationMember(operationId, session.user.id)
	if (!caller?.organizationId) throw new TRPCError({ code: 'FORBIDDEN' })
	const organizationId = caller.organizationId

	await requireCanManageOperationMember(session, operationId, organizationId, undefined, role)

	const organization = await findLiveOrganization(organizationId)
	if (!organization) throw new TRPCError({ code: 'NOT_FOUND' })

	// The picker only lists this Organization's members; the server checks anyway.
	const [targetOrgMembership] = await db
		.select({ id: authMembers.id })
		.from(authMembers)
		.where(
			and(
				eq(authMembers.organizationId, organization.betterAuthOrganizationId),
				eq(authMembers.userId, userId),
				eq(authMembers.membershipStatus, 'ACTIVE'),
			),
		)
	if (!targetOrgMembership) {
		throw new TRPCError({
			code: 'FORBIDDEN',
			message: 'Target user is not a member of the caller’s own Organization',
		})
	}

	if (await findOperationMember(operationId, userId)) {
		throw new TRPCError({
			code: 'BAD_REQUEST',
			message: 'User is already a member of this Operation',
		})
	}

	await assertTrialParticipantCapacity(operationId, { role, userId })

	const row = await db.transaction(async (tx) => {
		const inserted = await insertReturning(
			tx
				.insert(operationMembers)
				.values({ id: generateId(), operationId, userId, organizationId, role })
				.returning(),
		)
		await acceptPendingInvitationsTx(tx, operationId, userId)
		return inserted
	})
	await logOperationMemberEvent('OPERATION_MEMBER_ADDED', session.user.id, row)
	return row
}

// The Journal line of a direct add or a removal. Other stations reload their
// list of people on it.
export async function logOperationMemberEvent(
	code: 'OPERATION_MEMBER_ADDED' | 'OPERATION_MEMBER_REMOVED',
	actorId: string,
	member: { operationId: string; userId: string },
): Promise<void> {
	// The change is already committed: a failed name lookup must not turn it into an error.
	const [user] = await db
		.select({ name: users.name })
		.from(users)
		.where(eq(users.id, member.userId))
		.catch(() => [])
	const name = user?.name ?? member.userId
	await logSystemEvent({
		operationId: member.operationId,
		actorId,
		code,
		description:
			code === 'OPERATION_MEMBER_ADDED'
				? `${name} ajouté à l'Opération.`
				: `${name} retiré de l'Opération.`,
		visibility: 'OPERATION',
		targetLabel: name,
	})
}
