import {
	and,
	db,
	eq,
	operationInvitations,
	operationMembers,
	operations,
	sql,
	users,
} from '@faufil/db'
import {
	type CreateOperationInvitationInput,
	type OperationInvitation,
	generateId,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { rejectAgentInvitee } from './agent-invitee'
import { insertReturning, updateReturning } from './db-helpers'
import { INVITATION_TTL_MS, sendInvitationEmail } from './operation-invitation-email'
import { requireCanManageOperationMember } from './operation-member-permission'
import { assertOrganizationsNotBlocked } from './organization-block'
import { requireParticipatingOrganization } from './participating-organization'
import { assertInvitationPending } from './routers/invitation-status'
import { logSystemEvent } from './system-journal'
import { assertTrialParticipantCapacity } from './trial-participant-capacity'
import type { Context } from './trpc-context'

async function findOperation(operationId: string) {
	const [operation] = await db.select().from(operations).where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	return operation
}

async function rejectCurrentParticipant(operationId: string, email: string): Promise<void> {
	const [member] = await db
		.select({ id: operationMembers.id })
		.from(operationMembers)
		.innerJoin(users, eq(users.id, operationMembers.userId))
		.where(
			and(eq(operationMembers.operationId, operationId), sql`lower(${users.email}) = ${email}`),
		)
	if (member) {
		throw new TRPCError({ code: 'CONFLICT', message: 'This address is already in the Operation' })
	}
}

export async function createOperationInvitation(
	session: NonNullable<Context['session']>,
	input: CreateOperationInvitationInput,
): Promise<OperationInvitation> {
	const { operationId, role } = input
	const organizationId = input.organizationId ?? null
	const operation = await findOperation(operationId)
	await assertOrganizationsNotBlocked(operation.owningOrganizationId, organizationId)
	await requireCanManageOperationMember(session, operationId, organizationId, undefined, role)
	await requireParticipatingOrganization(operationId, input.organizationId)

	const email = input.email.toLowerCase()
	await rejectAgentInvitee(email)
	await rejectCurrentParticipant(operationId, email)
	await assertTrialParticipantCapacity(operationId, { role, email })

	const values = {
		role,
		organizationId,
		attachToOrganization: input.attachToOrganization ?? false,
		expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
	}
	// One invitation per (Operation, address): the lock makes a second simultaneous call
	// wait, then update the first one's row. The email is sent before the commit, so a
	// failed send rolls back the invitation, its new values and the shell account.
	const row = await db.transaction(async (tx) => {
		await tx.execute(
			sql`select pg_advisory_xact_lock(hashtext(${`invitation:${operationId}:${email}`}))`,
		)
		// Shell account (§2.3.3): the invitation references a real user from the start.
		await tx
			.insert(users)
			.values({ id: generateId(), name: email, email, emailVerified: false })
			.onConflictDoNothing({ target: users.email })

		const [existing] = await tx
			.select()
			.from(operationInvitations)
			.where(
				and(
					eq(operationInvitations.operationId, operationId),
					eq(operationInvitations.email, email),
					eq(operationInvitations.status, 'PENDING'),
				),
			)
		// Replacing an invitation is managing it: an Éditeur can't touch another
		// Organization's, nor an Admin one.
		if (existing) {
			await requireCanManageOperationMember(
				session,
				operationId,
				existing.organizationId,
				existing.role,
			)
		}
		const written = existing
			? await updateReturning(
					tx
						.update(operationInvitations)
						.set(values)
						.where(eq(operationInvitations.id, existing.id))
						.returning(),
				)
			: await insertReturning(
					tx
						.insert(operationInvitations)
						.values({ id: generateId(), operationId, email, invitedBy: session.user.id, ...values })
						.returning(),
				)
		await sendInvitationEmail(tx, written, operation)
		return written
	})

	logSystemEvent({
		operationId,
		actorId: session.user.id,
		code: 'OPERATION_INVITATION_SENT',
		description: `Invitation envoyée à ${row.email}.`,
		visibility: 'OPERATION',
		targetType: 'operationInvitation',
		targetId: row.id,
		targetLabel: row.email,
	})
	return row
}

export async function resendOperationInvitation(
	session: NonNullable<Context['session']>,
	id: string,
): Promise<OperationInvitation> {
	const [invitation] = await db
		.select()
		.from(operationInvitations)
		.where(eq(operationInvitations.id, id))
	if (!invitation) throw new TRPCError({ code: 'NOT_FOUND' })

	const { operationId, organizationId, role, email } = invitation
	await requireCanManageOperationMember(session, operationId, organizationId, undefined, role)
	assertInvitationPending(invitation) // A cancelled invitation is not re-sent
	const operation = await findOperation(operationId)
	await assertOrganizationsNotBlocked(operation.owningOrganizationId, organizationId)

	// An expired invitation no longer counts toward the trial limit: re-sending adds it back.
	if (invitation.expiresAt < new Date()) {
		await assertTrialParticipantCapacity(operationId, { role, email })
	}

	return db.transaction(async (tx) => {
		const row = await updateReturning(
			tx
				.update(operationInvitations)
				.set({ expiresAt: new Date(Date.now() + INVITATION_TTL_MS) })
				.where(eq(operationInvitations.id, invitation.id))
				.returning(),
		)
		await sendInvitationEmail(tx, row, operation)
		return row
	})
}
