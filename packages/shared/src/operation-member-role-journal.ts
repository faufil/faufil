import { and, db, eq, operationMembers, users } from '@faufil/db'
import { type OperationRole, generateId } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { insertReturning } from './db-helpers'
import type { Transaction } from './live-organization'
import { assertOperationKeepsAdminTx } from './only-admin'
import { acceptPendingInvitationsTx } from './operation-join'
import type { OperationMemberRow } from './operation-member-lookup'
import { emitStreamAccessChanged } from './stream-access'
import { insertSystemEventTx } from './system-journal-tx'

// The Journal speaks French: the role names of CONTEXT.md.
const ROLE_LABEL: Record<OperationRole, string> = {
	ADMIN: 'Admin',
	EDITOR: 'Éditeur',
	MEMBER: 'Membre',
	OBSERVER: 'Observateur',
	ACTEUR: 'Acteur',
}

interface RoleChange {
	operationId: string
	actorId: string
	userId: string
	before: OperationRole | null
	after: OperationRole
	// An Organization Admin or Editor gave themselves this role.
	selfPromoted: boolean
}

export function describeRoleChange(
	name: string,
	change: Pick<RoleChange, 'before' | 'after' | 'selfPromoted'>,
): string {
	const after = ROLE_LABEL[change.after]
	const roles = change.before ? `${ROLE_LABEL[change.before]} → ${after}` : after
	return change.selfPromoted ? `${name} : ${roles}, entré seul.` : `${name} : ${roles}.`
}

// Who, which role before, which after, written in the transaction of the
// change itself. Returns the broadcast to run after commit, or null when nothing changed.
async function logRoleChangeTx(tx: Transaction, change: RoleChange): Promise<(() => void) | null> {
	if (change.before === change.after) return null
	const [user] = await tx
		.select({ name: users.name })
		.from(users)
		.where(eq(users.id, change.userId))
	const name = user?.name ?? change.userId
	return insertSystemEventTx(tx, {
		operationId: change.operationId,
		actorId: change.actorId,
		code: 'OPERATION_MEMBER_ROLE_CHANGED',
		description: describeRoleChange(name, change),
		visibility: 'OPERATION',
		targetLabel: name,
	})
}

// `operationMember.updateRole`: only the role changes.
export async function updateRoleWithJournal(
	actorId: string,
	target: OperationMemberRow,
	role: OperationRole,
): Promise<OperationMemberRow> {
	const { operationId, userId } = target
	const { row, announce } = await db.transaction(async (tx) => {
		if (role !== 'ADMIN') await assertOperationKeepsAdminTx(tx, operationId, userId)
		// Read under the row lock: a concurrent change can't make "before" stale.
		const [current] = await tx
			.select({ role: operationMembers.role })
			.from(operationMembers)
			.where(eq(operationMembers.id, target.id))
			.for('update')
		const [row] = await tx
			.update(operationMembers)
			.set({ role })
			.where(eq(operationMembers.id, target.id))
			.returning()
		if (!row) throw new TRPCError({ code: 'NOT_FOUND' })
		const before = current?.role ?? target.role
		const change = { operationId, actorId, userId, before, after: role }
		return { row, announce: await logRoleChangeTx(tx, { ...change, selfPromoted: false }) }
	})
	announce?.()
	emitStreamAccessChanged(userId) // Their open streams read the new role
	return row
}

// `operationMember.selfPromote`: the role asked for replaces any current one,
// unlike a join. The rule lets them back in on their own; the Journal shows it.
export async function selfPromoteWithJournal(input: {
	operationId: string
	organizationId: string
	userId: string
	role: OperationRole
}): Promise<OperationMemberRow> {
	const { operationId, organizationId, userId, role } = input
	const { row, announce } = await db.transaction(async (tx) => {
		if (role !== 'ADMIN') await assertOperationKeepsAdminTx(tx, operationId, userId)
		const [previous] = await tx
			.select({ role: operationMembers.role })
			.from(operationMembers)
			.where(
				and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)),
			)
			.for('update')
		const row = await insertReturning(
			tx
				.insert(operationMembers)
				.values({ id: generateId(), operationId, userId, organizationId, role })
				.onConflictDoUpdate({
					target: [operationMembers.operationId, operationMembers.userId],
					set: { organizationId, role },
				})
				.returning(),
		)
		await acceptPendingInvitationsTx(tx, operationId, userId)
		const before = previous?.role ?? null
		const change = { operationId, actorId: userId, userId, before, after: role }
		return { row, announce: await logRoleChangeTx(tx, { ...change, selfPromoted: true }) }
	})
	announce?.()
	emitStreamAccessChanged(userId) // Their open streams read the new role
	return row
}
