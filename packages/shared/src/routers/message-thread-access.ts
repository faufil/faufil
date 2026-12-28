import { assets, db, eq, messages, teams } from '@faufil/db'
import { type MessageAudienceTarget, canReadMessage } from '@faufil/domain'

import { type MessageThreadRef, realtimeEventBus } from '../realtime-events'
import { resolveMessageIdentityOrNull, toReader } from './message-identity'

// Who may read a fil, outside the router so the realtime channels and
// the `message.read` event use it without importing `message.ts`.

export function emitMessageRead(operationId: string, thread: MessageThreadRef): void {
	realtimeEventBus.emit('event', {
		type: 'message.read',
		operationId,
		targetType: thread.targetType,
		targetOrganizationId: thread.targetOrganizationId,
		targetTeamId: thread.targetTeamId,
		targetAssetId: thread.targetAssetId,
	})
}

// The Organization owning a `team`/`asset` target (a Team/Asset always belongs
// to exactly one) — resolved via a join, since the message row itself only
// ever stores one of the three target ids. Shared by every path that needs a
// full `MessageAudienceTarget` from a stored row: `send`'s replyToMessageId
// check, `list`'s "mine" merge, `isMessageVisibleToCaller`.
export async function resolveTargetFromRow(row: MessageThreadRef): Promise<MessageAudienceTarget> {
	let ownerOrganizationId: string | null = null
	if (row.targetType === 'organization') {
		ownerOrganizationId = row.targetOrganizationId
	} else if (row.targetType === 'team' && row.targetTeamId) {
		const [team] = await db
			.select({ organizationId: teams.organizationId })
			.from(teams)
			.where(eq(teams.id, row.targetTeamId))
		ownerOrganizationId = team?.organizationId ?? null
	} else if (row.targetType === 'asset' && row.targetAssetId) {
		const [asset] = await db
			.select({ organizationId: assets.organizationId })
			.from(assets)
			.where(eq(assets.id, row.targetAssetId))
		ownerOrganizationId = asset?.organizationId ?? null
	}
	return {
		targetType: row.targetType,
		targetOrganizationId: row.targetOrganizationId,
		targetTeamId: row.targetTeamId,
		targetAssetId: row.targetAssetId,
		ownerOrganizationId,
	}
}

// Whether this caller may read one fil — re-derives their identity on every call
// (their Organization/Team/Asset can change while a subscription stays open).
// Non-throwing: a caller who isn't an Operation member simply sees nothing.
export async function isThreadVisibleToCaller(
	userId: string,
	operationId: string,
	thread: MessageThreadRef,
): Promise<boolean> {
	const identity = await resolveMessageIdentityOrNull(userId, operationId)
	if (!identity) return false
	return canReadMessage(await resolveTargetFromRow(thread), toReader(identity))
}

// Same question for one stored Message, exactly like the former `isBroadcastVisibleToCaller`.
export async function isMessageVisibleToCaller(
	userId: string,
	operationId: string,
	messageId: string,
): Promise<boolean> {
	const [message] = await db.select().from(messages).where(eq(messages.id, messageId))
	if (!message || message.operationId !== operationId) return false
	return isThreadVisibleToCaller(userId, operationId, message)
}
