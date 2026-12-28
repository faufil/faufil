// Disabling an Agent cuts everything it created at once: pending
// invitations and active links, across every Organization and Operation. Already accepted
// invitations are left alone (the person stays a member), and re-enabling restores nothing.
import {
	agents,
	and,
	apiKeys,
	db,
	eq,
	isNull,
	operationInvitations,
	operationJoinLinks,
	operationPublicLinks,
	organizationInvitations,
} from '@faufil/db'

import { revokePublicLinkAndSessions } from './operation-public-link-revoke'
import { roleLabel } from './role-label'
import { logSystemEvent } from './system-journal'

export interface CancelledByAgent {
	organizationInvitations: number
	operationInvitations: number
	joinLinks: number
	publicLinks: number
}

export async function cancelEverythingCreatedBy(
	agentUserId: string,
	actorId: string,
): Promise<CancelledByAgent> {
	const organizationInvitationRows = await db
		.update(organizationInvitations)
		.set({ status: 'CANCELLED', updatedAt: new Date() })
		.where(
			and(
				eq(organizationInvitations.invitedBy, agentUserId),
				eq(organizationInvitations.status, 'PENDING'),
			),
		)
		.returning({ id: organizationInvitations.id })

	const operationInvitationRows = await db
		.update(operationInvitations)
		.set({ status: 'CANCELLED', updatedAt: new Date() })
		.where(
			and(
				eq(operationInvitations.invitedBy, agentUserId),
				eq(operationInvitations.status, 'PENDING'),
			),
		)
		.returning({ id: operationInvitations.id })

	const joinLinkRows = await db
		.update(operationJoinLinks)
		.set({ revokedAt: new Date() })
		.where(and(eq(operationJoinLinks.createdBy, agentUserId), isNull(operationJoinLinks.revokedAt)))
		.returning({
			id: operationJoinLinks.id,
			operationId: operationJoinLinks.operationId,
			role: operationJoinLinks.role,
		})
	for (const link of joinLinkRows) {
		logSystemEvent({
			operationId: link.operationId,
			actorId,
			code: 'OPERATION_JOIN_LINK_REVOKED',
			description: `Lien de jointure révoqué (rôle ${roleLabel(link.role)}).`,
			visibility: 'OPERATION',
			targetType: 'operationJoinLink',
			targetId: link.id,
			targetLabel: link.role,
		})
	}

	const publicLinkRows = await db
		.select({
			id: operationPublicLinks.id,
			operationId: operationPublicLinks.operationId,
			label: operationPublicLinks.label,
			serviceUserId: operationPublicLinks.serviceUserId,
		})
		.from(operationPublicLinks)
		.where(
			and(eq(operationPublicLinks.createdBy, agentUserId), isNull(operationPublicLinks.revokedAt)),
		)
	for (const link of publicLinkRows) {
		await revokePublicLinkAndSessions(link)
		logSystemEvent({
			operationId: link.operationId,
			actorId,
			code: 'OPERATION_PUBLIC_LINK_REVOKED',
			description: `Lien public révoqué (« ${link.label} »).`,
			visibility: 'OPERATION',
			targetType: 'operationPublicLink',
			targetId: link.id,
			targetLabel: link.label,
		})
	}

	return {
		organizationInvitations: organizationInvitationRows.length,
		operationInvitations: operationInvitationRows.length,
		joinLinks: joinLinkRows.length,
		publicLinks: publicLinkRows.length,
	}
}

// Order matters: status and keys first, so the Agent can't create
// anything while its leftovers are being cancelled.
export async function disableAgent(
	agentUserId: string,
	actorId: string,
): Promise<CancelledByAgent> {
	await db
		.update(agents)
		.set({ disabledAt: new Date() })
		.where(and(eq(agents.userId, agentUserId), isNull(agents.disabledAt)))
	await db.update(apiKeys).set({ enabled: false }).where(eq(apiKeys.referenceId, agentUserId))
	return cancelEverythingCreatedBy(agentUserId, actorId)
}
