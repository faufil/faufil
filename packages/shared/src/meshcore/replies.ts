// The Coordination's replies by radio: « SOS reçu », « SOS pris en charge » and messages,
// each signed with its recipient's key (`@faufil/meshcore` reply.ts). Phones with internet and
// a beacon fetch the pending ones and send them; the recipient's signed acknowledgement ends
// them, as does her internet coming back or 12 hours. No point, zone or Dépêche goes this way.
import {
	alerts,
	and,
	assets,
	assignments,
	db,
	eq,
	gt,
	inArray,
	isNull,
	meshcoreReplies,
	ne,
	users,
} from '@faufil/db'
import {
	type RecordChannel,
	type SmsDepositResult,
	base64UrlEncode,
	generateId,
	readUint,
	smsShortId,
} from '@faufil/domain'
import { type ReplyContent, encodeReply } from '@faufil/meshcore'

import { emitMeshcoreRepliesChanged } from '../realtime-events'
import { smsRecordKey } from '../sms-record-key'
import { radioReachable } from './radio-reach'

export const REPLY_LIFETIME_MS = 12 * 60 * 60_000

type Subject = { alertId: string; messageId?: never } | { messageId: string; alertId?: never }

/** Signs and keeps one reply; the same one asked twice gives back the first bytes. */
async function createReply(
	operationId: string,
	recipientUserId: string,
	content: ReplyContent,
	subject: Subject,
): Promise<string> {
	const id = generateId()
	const number = readUint(smsShortId(id, 4), 0, 4)
	const now = new Date()
	const key = smsRecordKey(operationId, recipientUserId)
	const bytes = base64UrlEncode(
		encodeReply({ number, recipientUserId, at: now, content }, operationId, key),
	)
	const [inserted] = await db
		.insert(meshcoreReplies)
		.values({
			id,
			operationId,
			recipientUserId,
			number,
			kind: content.kind,
			bytes,
			alertId: subject.alertId ?? null,
			messageId: subject.messageId ?? null,
			createdAt: now,
			expiresAt: new Date(now.getTime() + REPLY_LIFETIME_MS),
		})
		.onConflictDoNothing()
		.returning({ bytes: meshcoreReplies.bytes })
	if (inserted) {
		emitMeshcoreRepliesChanged(operationId)
		return inserted.bytes
	}
	const [existing] = await db
		.select({ bytes: meshcoreReplies.bytes })
		.from(meshcoreReplies)
		.where(
			and(
				eq(meshcoreReplies.kind, content.kind),
				eq(meshcoreReplies.recipientUserId, recipientUserId),
				subject.alertId
					? eq(meshcoreReplies.alertId, subject.alertId)
					: eq(meshcoreReplies.messageId, subject.messageId ?? ''),
			),
		)
	// Same number taken by another reply (one chance in four billion): the next call retries.
	return existing?.bytes ?? ''
}

type AlertRow = typeof alerts.$inferSelect

const attemptOf = (alert: Pick<AlertRow, 'sosAttemptKey'>) =>
	alert.sosAttemptKey && /^[0-9a-f]{16}$/.test(alert.sosAttemptKey)
		? Uint8Array.from(alert.sosAttemptKey.match(/../g) ?? [], (hex) => Number.parseInt(hex, 16))
		: null

/**
 * A SOS deposited from a beacon gets its « reçu » back in the same answer, for the phone that
 * deposits to send at once. A SOS heard again gets the same reply.
 */
export async function withSosReceivedReplies(
	operationId: string,
	channel: RecordChannel,
	results: SmsDepositResult[],
): Promise<SmsDepositResult[]> {
	if (channel.kind !== 'beacon') return results
	const alertIds = results.flatMap((entry) => (entry.alertId ? [entry.alertId] : []))
	if (alertIds.length === 0) return results
	const rows = await db
		.select({ id: alerts.id, userId: alerts.userId, sosAttemptKey: alerts.sosAttemptKey })
		.from(alerts)
		.where(and(inArray(alerts.id, alertIds), eq(alerts.cause, 'sos')))
	const replies = new Map<string, string>()
	for (const alert of rows) {
		const sosAttemptShortId = attemptOf(alert)
		if (!alert.userId || !sosAttemptShortId) continue
		const content = { kind: 'sosReceived' as const, sosAttemptShortId }
		replies.set(
			alert.id,
			await createReply(operationId, alert.userId, content, { alertId: alert.id }),
		)
	}
	return results.map((entry) => {
		const reply = entry.alertId ? replies.get(entry.alertId) : undefined
		return reply ? { ...entry, reply } : entry
	})
}

/** « Pris en charge par » for a SOS whose author is reachable by radio only. */
export async function replyTakenInCharge(alert: AlertRow): Promise<void> {
	const sosAttemptShortId = attemptOf(alert)
	const { userId, acknowledgedBy } = alert
	if (alert.cause !== 'sos' || !userId || !acknowledgedBy || !sosAttemptShortId) return
	if (!(await radioReachable(alert.operationId, [userId])).has(userId)) return
	const [taker] = await db
		.select({ name: users.name })
		.from(users)
		.where(eq(users.id, acknowledgedBy))
	if (!taker) return
	const content = { kind: 'sosTakenInCharge' as const, sosAttemptShortId, takenBy: taker.name }
	await createReply(alert.operationId, userId, content, { alertId: alert.id })
}

export interface SentMessage {
	id: string
	operationId: string
	authorId: string | null
	isDescending: boolean
	text: string
	targetType: 'operation' | 'organization' | 'team' | 'asset'
	targetOrganizationId: string | null
	targetTeamId: string | null
	targetAssetId: string | null
}

function targetAssets(message: SentMessage) {
	switch (message.targetType) {
		case 'asset':
			return eq(assets.id, message.targetAssetId ?? '')
		case 'team':
			return eq(assets.teamId, message.targetTeamId ?? '')
		case 'organization':
			return eq(assets.organizationId, message.targetOrganizationId ?? '')
		case 'operation':
			return undefined
	}
}

/** One reply per person of the audience reachable by radio only, never one for all. */
export async function replyToMessage(message: SentMessage): Promise<void> {
	if (!message.isDescending || message.text.trim() === '') return
	const crew = await db
		.selectDistinct({ userId: assignments.userId })
		.from(assignments)
		.innerJoin(assets, eq(assets.id, assignments.assetId))
		.where(
			and(
				eq(assets.operationId, message.operationId),
				targetAssets(message),
				isNull(assignments.endedAt),
				message.authorId ? ne(assignments.userId, message.authorId) : undefined,
			),
		)
	const userIds = crew.flatMap(({ userId }) => (userId ? [userId] : []))
	const reachable = await radioReachable(message.operationId, userIds)
	const content = { kind: 'message' as const, text: message.text }
	for (const userId of reachable) {
		await createReply(message.operationId, userId, content, { messageId: message.id })
	}
}

/** The replies still to send, oldest first. */
export async function openReplies(operationId: string, now = new Date()) {
	return db
		.select({
			id: meshcoreReplies.id,
			recipientUserId: meshcoreReplies.recipientUserId,
			bytes: meshcoreReplies.bytes,
			createdAt: meshcoreReplies.createdAt,
		})
		.from(meshcoreReplies)
		.where(
			and(
				eq(meshcoreReplies.operationId, operationId),
				isNull(meshcoreReplies.acknowledgedAt),
				gt(meshcoreReplies.expiresAt, now),
			),
		)
		.orderBy(meshcoreReplies.createdAt)
}
