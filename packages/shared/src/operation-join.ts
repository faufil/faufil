// What joining an Operation writes, shared by operationJoinLink.join,
// operationInvitation.accept, operationMember.addExisting and selfPromote. Joining
// never changes the role nor the Organization of someone already in the Operation
// (a role is changed in Participants), and it closes their pending invitations to
// it, so a later acceptance can't change their role nor count them twice in a trial.
import { and, authMembers, eq, operationInvitations, operationMembers, sql, users } from '@faufil/db'
import { generateId } from '@faufil/domain'

import { type Transaction, findLiveOrganization } from './live-organization'

type OperationRole = (typeof operationMembers.$inferInsert)['role']

// What a join link or an invitation grants.
export interface OperationJoin {
	operationId: string
	userId: string
	organizationId: string | null
	role: OperationRole
	// The "also add them to the Organization" box.
	attachToOrganization: boolean
}

// Returns the role the User holds once in: the one they already had, if any.
export async function joinOperationTx(
	tx: Transaction,
	join: OperationJoin,
): Promise<OperationRole> {
	const { operationId, userId, organizationId, role } = join
	await tx
		.insert(operationMembers)
		.values({ id: generateId(), operationId, userId, organizationId, role })
		.onConflictDoNothing({ target: [operationMembers.operationId, operationMembers.userId] })
	if (join.attachToOrganization && organizationId) {
		await attachToOrganizationTx(tx, organizationId, userId)
	}
	await acceptPendingInvitationsTx(tx, operationId, userId)
	const [held] = await tx
		.select({ role: operationMembers.role })
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	return held?.role ?? role
}

// Every PENDING invitation to this Operation addressed to the User, compared in
// lower case, becomes ACCEPTED.
export async function acceptPendingInvitationsTx(
	tx: Transaction,
	operationId: string,
	userId: string,
): Promise<void> {
	const [user] = await tx.select({ email: users.email }).from(users).where(eq(users.id, userId))
	if (!user) return
	await tx
		.update(operationInvitations)
		.set({ status: 'ACCEPTED' })
		.where(
			and(
				eq(operationInvitations.operationId, operationId),
				eq(operationInvitations.status, 'PENDING'),
				eq(sql`lower(${operationInvitations.email})`, user.email.toLowerCase()),
			),
		)
}

// An active MEMBER of the Organization, unless they already belong to it.
async function attachToOrganizationTx(
	tx: Transaction,
	organizationId: string,
	userId: string,
): Promise<void> {
	const organization = await findLiveOrganization(organizationId, tx)
	if (!organization) return
	await tx
		.insert(authMembers)
		.values({
			id: generateId(),
			organizationId: organization.betterAuthOrganizationId,
			userId,
			role: 'member',
			organizationRole: 'MEMBER',
			membershipStatus: 'ACTIVE',
			createdAt: new Date(),
		})
		.onConflictDoNothing({ target: [authMembers.organizationId, authMembers.userId] })
}
