// An Instance Manager blocks a `TRIAL` Organization after an abuse
// report. Its open Operations close as by hand, its pending invitations and links are
// cancelled, and it can no longer create or open an Operation, invite or create a link.
// Unblocking gives these back at any Palier, without reopening the Operations. Nothing is
// deleted, and the reason goes to the Registre d'instance only.
import {
	and,
	db,
	eq,
	inArray,
	isNull,
	operationInvitations,
	operationJoinLinks,
	operationPublicLinks,
	operations,
	or,
	organizationInvitations,
	organizations,
	sessions,
} from '@faufil/db'
import {
	ORGANIZATION_BLOCKED,
	type OperationStatus,
	type OrganizationBlockWarnings,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { logInstanceAuditEvent } from './instance-audit'
import { type Transaction, isLiveOrganization } from './live-organization'
import { operationCloseWarnings } from './operation-close-warnings'
import { afterOperationClosed } from './operation-closure'
import { revokeSession } from './session-revocation'
import { logSystemEvent } from './system-journal'
import type { CallOrigin } from './trpc-context'

const blockedError = () => new TRPCError({ code: 'FORBIDDEN', message: ORGANIZATION_BLOCKED })

// For a caller that already holds the Organization row.
export function rejectBlockedOrganization(organization: { blockedAt: Date | null }): void {
	if (organization.blockedAt) throw blockedError()
}

// `null` (an Operation whose owner was dissolved) is never blocked.
export async function assertOrganizationNotBlocked(
	organizationId: string | null,
	executor: Transaction | typeof db = db,
): Promise<void> {
	if (!organizationId) return
	const [row] = await executor
		.select({ blockedAt: organizations.blockedAt })
		.from(organizations)
		.where(eq(organizations.id, organizationId))
	if (row) rejectBlockedOrganization(row)
}

// `operation.update`: a blocked Organization may still close an Operation, nothing else
// (open it, put it back in preparation, reopen it).
export async function assertBlockAllowsStatus(
	organizationId: string | null,
	status: OperationStatus | undefined,
): Promise<void> {
	if (status !== undefined && status !== 'CLOSED')
		await assertOrganizationNotBlocked(organizationId)
}

// An invitation or a join link involves the Operation's owner and the Organization it brings
// people into: neither may be blocked.
export async function assertOrganizationsNotBlocked(
	...organizationIds: (string | null | undefined)[]
): Promise<void> {
	for (const id of organizationIds) await assertOrganizationNotBlocked(id ?? null)
}

// The gestures that start from an Operation: invite, create a link, join.
export async function assertOperationOwnerNotBlocked(operationId: string): Promise<void> {
	const [row] = await db
		.select({ blockedAt: organizations.blockedAt })
		.from(operations)
		.innerJoin(organizations, eq(organizations.id, operations.owningOrganizationId))
		.where(eq(operations.id, operationId))
	if (row) rejectBlockedOrganization(row)
}

// The Operations the block closes: the open ones it owns.
const ownedAndOpen = (organizationId: string) =>
	and(eq(operations.owningOrganizationId, organizationId), eq(operations.status, 'ACTIVE'))

const activeOperationIds = async (organizationId: string) =>
	(await db.select({ id: operations.id }).from(operations).where(ownedAndOpen(organizationId))).map(
		(row) => row.id,
	)

// What the confirmation names before the block closes the open Operations.
export async function organizationBlockWarnings(
	organizationId: string,
): Promise<OrganizationBlockWarnings> {
	const ids = await activeOperationIds(organizationId)
	const warnings = await Promise.all(ids.map(operationCloseWarnings))
	return {
		openOperations: ids.length,
		soloOutings: warnings.reduce((sum, w) => sum + w.soloOutings.length, 0),
		alerts: warnings.reduce((sum, w) => sum + w.alerts.length, 0),
	}
}

interface BlockGesture {
	organizationId: string
	reason: string
	actorUserId: string
	origin?: CallOrigin
}

// Locks the Organization row: a second concurrent block or unblock waits, then reads the
// state the first one left and writes nothing (one Registre line, not two).
async function lockOrganization(tx: Transaction, organizationId: string) {
	const [org] = await tx
		.select({
			name: organizations.name,
			tier: organizations.tier,
			blockedAt: organizations.blockedAt,
		})
		.from(organizations)
		.where(and(eq(organizations.id, organizationId), isLiveOrganization))
		.for('update')
	if (!org) throw new TRPCError({ code: 'NOT_FOUND' })
	return org
}

// Everything that would let someone in: the pending invitations to the Organization and to
// the Operations it owns or is invited under, their join links, and its public links.
async function cancelEntries(tx: Transaction, organizationId: string, now: Date) {
	const owned = tx
		.select({ id: operations.id })
		.from(operations)
		.where(eq(operations.owningOrganizationId, organizationId))
	await tx
		.update(organizationInvitations)
		.set({ status: 'CANCELLED' })
		.where(
			and(
				eq(organizationInvitations.organizationId, organizationId),
				eq(organizationInvitations.status, 'PENDING'),
			),
		)
	await tx
		.update(operationInvitations)
		.set({ status: 'CANCELLED' })
		.where(
			and(
				eq(operationInvitations.status, 'PENDING'),
				or(
					inArray(operationInvitations.operationId, owned),
					eq(operationInvitations.organizationId, organizationId),
				),
			),
		)
	await tx
		.update(operationJoinLinks)
		.set({ revokedAt: now })
		.where(
			and(
				isNull(operationJoinLinks.revokedAt),
				or(
					inArray(operationJoinLinks.operationId, owned),
					eq(operationJoinLinks.organizationId, organizationId),
				),
			),
		)
	return tx
		.update(operationPublicLinks)
		.set({ revokedAt: now })
		.where(
			and(isNull(operationPublicLinks.revokedAt), inArray(operationPublicLinks.operationId, owned)),
		)
		.returning({ serviceUserId: operationPublicLinks.serviceUserId })
}

// The rest of a closure by hand (`operation.update` to CLOSED), after the commit: the
// Journal line, the Tournées and the Sorties en solo. Signed by no one, as
// the planned-end sweep does: the Instance Manager holds no role in the Operation.
async function finishClosure(operationId: string) {
	logSystemEvent({
		operationId,
		actorId: null,
		code: 'OPERATION_STATUS_CHANGED',
		description: 'Statut : Ouverte → Clôturée (Organisation bloquée).',
		visibility: 'OPERATION',
	})
	await afterOperationClosed(operationId, null)
}

// A public link's view already open loses access at once, as with `operationPublicLink.revoke`.
async function cutPublicLinkSessions(serviceUserIds: string[]) {
	if (serviceUserIds.length === 0) return
	const live = await db
		.select({ id: sessions.id, userId: sessions.userId })
		.from(sessions)
		.where(inArray(sessions.userId, serviceUserIds))
	for (const session of live) await revokeSession(session.id, session.userId)
}

export async function blockTrialOrganization(input: BlockGesture): Promise<void> {
	const now = new Date()
	const outcome = await db.transaction(async (tx) => {
		const org = await lockOrganization(tx, input.organizationId)
		if (org.tier !== 'TRIAL') {
			throw new TRPCError({
				code: 'FORBIDDEN',
				message: 'Only a TRIAL Organization can be blocked',
			})
		}
		if (org.blockedAt) return null
		await tx
			.update(organizations)
			.set({ blockedAt: now })
			.where(eq(organizations.id, input.organizationId))
		const closed = await tx
			.update(operations)
			.set({ status: 'CLOSED', closedAt: now })
			.where(ownedAndOpen(input.organizationId))
			.returning({ id: operations.id })
		const publicLinks = await cancelEntries(tx, input.organizationId, now)
		await logInstanceAuditEvent(
			{
				actorUserId: input.actorUserId,
				origin: input.origin,
				action: 'organization.blocked',
				targetType: 'organization',
				targetId: input.organizationId,
				description: `Organisation ${org.name} bloquée : ${input.reason}`,
				metadata: { reason: input.reason, closedOperationIds: closed.map((row) => row.id) },
			},
			tx,
		)
		return { closed, publicLinks }
	})
	if (!outcome) return
	for (const { id } of outcome.closed) await finishClosure(id)
	await cutPublicLinkSessions(outcome.publicLinks.map((link) => link.serviceUserId))
}

// Possible at any Palier: an Organization blocked then moved to FREE stays blocked until here.
export async function unblockOrganization(input: BlockGesture): Promise<void> {
	await db.transaction(async (tx) => {
		const org = await lockOrganization(tx, input.organizationId)
		if (!org.blockedAt) return
		await tx
			.update(organizations)
			.set({ blockedAt: null })
			.where(eq(organizations.id, input.organizationId))
		await logInstanceAuditEvent(
			{
				actorUserId: input.actorUserId,
				origin: input.origin,
				action: 'organization.unblocked',
				targetType: 'organization',
				targetId: input.organizationId,
				description: `Organisation ${org.name} débloquée : ${input.reason}`,
				metadata: { reason: input.reason },
			},
			tx,
		)
	})
}
