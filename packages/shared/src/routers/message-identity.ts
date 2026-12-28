import { and, assets, assignments, db, eq, isNull, operationMembers } from '@faufil/db'
import type { MessageAudienceReader, OperationRole } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

// Who the caller is for the Messages of an Operation. Its own module so the
// procedures beside `message.ts` (the Fichiers tab) read it without importing the router.

export interface MessageIdentity {
	role: OperationRole
	organizationId: string | null
	teamId: string | null
	assetId: string | null
	hasActiveAssignment: boolean
}

// The caller's own resolved identity for this Operation — field identity first
// (the Organization/Team/Asset of their currently active Assignment), falling
// back to their Operation Role's reference Organization for PC staff with no
// current Asset. Exactly what the former `resolveAudience` computed for
// Broadcast, extended with `assetId`/`hasActiveAssignment` since the unified
// Message needs both for the write table. Non-throwing — `null`
// when the caller isn't an Operation member at all, so `isMessageVisibleToCaller`
// (used by the field's long-lived realtime subscription, re-resolved per event)
// can answer "not visible" rather than throw mid-stream.
export async function resolveMessageIdentityOrNull(
	userId: string,
	operationId: string,
): Promise<MessageIdentity | null> {
	const [member] = await db
		.select()
		.from(operationMembers)
		.where(and(eq(operationMembers.operationId, operationId), eq(operationMembers.userId, userId)))
	if (!member) return null

	const [assigned] = await db
		.select({ assetId: assets.id, organizationId: assets.organizationId, teamId: assets.teamId })
		.from(assignments)
		.innerJoin(assets, eq(assets.id, assignments.assetId))
		.where(
			and(
				eq(assignments.operationId, operationId),
				eq(assignments.userId, userId),
				isNull(assignments.endedAt),
			),
		)
	if (assigned) {
		return {
			role: member.role,
			organizationId: assigned.organizationId,
			teamId: assigned.teamId,
			assetId: assigned.assetId,
			hasActiveAssignment: true,
		}
	}

	return {
		role: member.role,
		organizationId: member.organizationId,
		teamId: null,
		assetId: null,
		hasActiveAssignment: false,
	}
}

export async function resolveMessageIdentity(
	userId: string,
	operationId: string,
): Promise<MessageIdentity> {
	const identity = await resolveMessageIdentityOrNull(userId, operationId)
	if (!identity) throw new TRPCError({ code: 'FORBIDDEN' })
	return identity
}

export function toReader(identity: MessageIdentity): MessageAudienceReader {
	return {
		role: identity.role,
		organizationId: identity.organizationId,
		teamId: identity.teamId,
		assetId: identity.assetId,
	}
}
