import { and, db, eq, operationMembers } from '@faufil/db'
import type { OperationRole } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import type { Context } from './trpc-context'

// The scope check of operationMember.updateRole/remove, operationInvitation and
// operationJoinLink, the same "who may grant which
// role to whom" rule: Admin acts on anyone; Éditeur only on members of their
// own organization, and never touching an Admin: neither granting that role
// nor acting on someone who already holds it (an Éditeur can't demote/remove
// an Admin of their own organization just because the org matches).
export async function requireCanManageOperationMember(
	session: NonNullable<Context['session']>,
	operationId: string,
	targetOrganizationId: string | null,
	targetCurrentRole?: OperationRole,
	newRole?: OperationRole,
): Promise<void> {
	const [caller] = await db
		.select()
		.from(operationMembers)
		.where(
			and(
				eq(operationMembers.operationId, operationId),
				eq(operationMembers.userId, session.user.id),
			),
		)

	if (!caller) throw new TRPCError({ code: 'FORBIDDEN' })
	if (caller.role === 'ADMIN') return
	if (
		caller.role === 'EDITOR' &&
		caller.organizationId !== null &&
		caller.organizationId === targetOrganizationId &&
		targetCurrentRole !== 'ADMIN' &&
		newRole !== 'ADMIN'
	) {
		return
	}
	throw new TRPCError({ code: 'FORBIDDEN' })
}
