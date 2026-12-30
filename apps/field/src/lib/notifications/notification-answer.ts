import { type MessageReplyTarget, generateId, messageReplyTargetSchema } from '@faufil/domain'

import type { OutboxEntry } from '../poi-outbox'
import type { NotificationData } from './types'

// « Accepter » and « Répondre » answer from the notification, the app staying closed. The
// gesture goes into the outbox, in the Operation the push came from, and leaves when the network
// is there; the notification then says what happened, never « envoyé » before the server agreed.
export type AnswerAction = 'accept' | 'reply'

export type AnswerOutcome =
	| 'sent'
	| 'queued'
	| 'refused'
	| 'signed-out'
	// « Répondre » in a fil the person may not write in (an iPhone shows the button app closed).
	| 'cannot-reply'
	| 'not-sendable'

export interface AnswerDeps {
	isSignedIn: () => Promise<boolean>
	// Puts the entry into the outbox and sends what it can: true once the server took it,
	// false while it waits for the network, 'refused' when the server will never take it.
	queueAndSend: (entry: OutboxEntry) => Promise<boolean | 'refused'>
	// Replaces the notification pressed with the outcome, without sound.
	show: (outcome: AnswerOutcome, action: AnswerAction, data: NotificationData) => Promise<void>
	// An iPhone push shown app closed carries no fil: the server says it, null when the person
	// may not write there. Throws when it cannot be asked (no network).
	fetchReplyTarget?: (logEntryId: string) => Promise<MessageReplyTarget | null>
	now?: () => number
}

export function str(value: unknown): string | undefined {
	return typeof value === 'string' && value !== '' ? value : undefined
}

function replyTargetOf(data: NotificationData): MessageReplyTarget | null {
	const parsed = messageReplyTargetSchema.safeParse(data.reply)
	return parsed.success ? parsed.data : null
}

// The fil asked of the server when the notification had none; unchanged data otherwise.
async function withReplyTarget(
	data: NotificationData,
	deps: AnswerDeps,
): Promise<NotificationData | 'unreachable'> {
	const logEntryId = str(data.logEntryId)
	if (replyTargetOf(data) || !deps.fetchReplyTarget || !logEntryId) return data
	try {
		const reply = await deps.fetchReplyTarget(logEntryId)
		return reply ? { ...data, reply } : data
	} catch {
		return 'unreachable'
	}
}

// The entry the button stands for, or null when the notification does not carry enough for it.
export function answerEntry(
	action: AnswerAction,
	data: NotificationData,
	now: number,
): OutboxEntry | null {
	const operationId = str(data.operationId)
	if (!operationId) return null
	const base = {
		id: generateId(),
		operationId,
		createdAt: now,
		status: 'pending',
		attempts: 0,
	} as const
	if (action === 'accept') {
		const poiAssignmentId = str(data.dispatchId)
		return poiAssignmentId ? { ...base, kind: 'poi-acknowledge', poiAssignmentId } : null
	}
	const reply = replyTargetOf(data)
	const text = str(typeof data.input === 'string' ? data.input.trim() : undefined)
	if (!reply || !text) return null
	return {
		...base,
		kind: 'message-send',
		targetType: reply.targetType,
		targetOrganizationId: reply.targetOrganizationId ?? undefined,
		targetTeamId: reply.targetTeamId ?? undefined,
		targetAssetId: reply.targetAssetId ?? undefined,
		text,
		// It quotes the Message and stays in its fil.
		replyToMessageId: reply.messageId,
	}
}

export async function answerFromNotification(
	action: AnswerAction,
	data: NotificationData,
	deps: AnswerDeps,
): Promise<AnswerOutcome> {
	const outcome = await answerOutcome(action, data, deps)
	await deps.show(outcome, action, data)
	return outcome
}

async function answerOutcome(
	action: AnswerAction,
	data: NotificationData,
	deps: AnswerDeps,
): Promise<AnswerOutcome> {
	// Signed out (the session expired): nothing is queued under nobody, and the person is told.
	if (!(await deps.isSignedIn())) return 'signed-out'
	const full = action === 'reply' ? await withReplyTarget(data, deps) : data
	if (full === 'unreachable') return 'not-sendable'
	const entry = answerEntry(action, full, (deps.now ?? Date.now)())
	if (!entry) return action === 'reply' && !replyTargetOf(full) ? 'cannot-reply' : 'not-sendable'
	const sent = await deps.queueAndSend(entry)
	if (sent === 'refused') return 'refused'
	return sent ? 'sent' : 'queued'
}

// The text that replaces the notification. A refused « Accepter »: the destination changed.
export function outcomeTextKey(outcome: AnswerOutcome, action: AnswerAction): string {
	const base = 'field.notifications.answer'
	switch (outcome) {
		case 'sent':
			return action === 'accept' ? `${base}.accepted` : `${base}.replySent`
		case 'queued':
			return `${base}.queued`
		case 'signed-out':
			return `${base}.signedOut`
		case 'refused':
			return action === 'accept' ? `${base}.destinationChanged` : `${base}.notSent`
		case 'cannot-reply':
			return `${base}.cannotReply`
		case 'not-sendable':
			return `${base}.notSent`
	}
}
