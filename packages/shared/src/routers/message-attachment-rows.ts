import {
	and,
	asc,
	db,
	eq,
	inArray,
	isNull,
	messageAttachments,
	operationPublicLinks,
} from '@faufil/db'
import {
	MESSAGE_ATTACHMENT_ERROR,
	type MessageAttachment,
	type MessageAudienceTarget,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import type { RealtimeEvent } from '../realtime-events'
import { withOrigins } from '../record-origin-read'

// Message attachments as `message.list`, `message.threads`,
// `message.send` and the realtime event carry them, and the join made by `message.send`.

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// The public-link visitor reads Messages through this service account.
export async function isPublicLinkServiceUser(userId: string): Promise<boolean> {
	const [link] = await db
		.select({ id: operationPublicLinks.id })
		.from(operationPublicLinks)
		.where(eq(operationPublicLinks.serviceUserId, userId))
	return link !== undefined
}

// The public-link visitor sees that a file is there, never its name.
export function withoutFileNames(event: RealtimeEvent, hideNames: boolean): RealtimeEvent {
	if (!hideNames || event.type !== 'message.created') return event
	return { ...event, attachments: event.attachments.map((file) => ({ ...file, name: null })) }
}

// What a reader gets of a stored file. No name once removed, nor for the public-link visitor.
export function toMessageAttachment(
	file: typeof messageAttachments.$inferSelect,
	options: { hideNames: boolean } = { hideNames: false },
): MessageAttachment {
	return {
		id: file.id,
		mimeType: file.mimeType,
		size: file.size,
		name: options.hideNames || file.removedAt ? null : file.name,
		width: file.width,
		height: file.height,
		removed: file.removedAt !== null,
	}
}

// One query for every Message of the page, in upload order. Its Origine comes along.
export async function withAttachments<T extends { id: string; relayedRecordId?: string | null }>(
	rows: T[],
	options: { hideNames: boolean },
) {
	const byMessage = new Map<string, MessageAttachment[]>()
	if (rows.length > 0) {
		const files = await db
			.select()
			.from(messageAttachments)
			.where(
				inArray(
					messageAttachments.messageId,
					rows.map((row) => row.id),
				),
			)
			.orderBy(asc(messageAttachments.createdAt), asc(messageAttachments.id))
		for (const file of files) {
			if (!file.messageId) continue
			const list = byMessage.get(file.messageId) ?? []
			list.push(toMessageAttachment(file, options))
			byMessage.set(file.messageId, list)
		}
	}
	return withOrigins(rows.map((row) => ({ ...row, attachments: byMessage.get(row.id) ?? [] })))
}

function sameTarget(
	file: typeof messageAttachments.$inferSelect,
	target: MessageAudienceTarget,
): boolean {
	return (
		file.targetType === target.targetType &&
		file.targetOrganizationId === target.targetOrganizationId &&
		file.targetTeamId === target.targetTeamId &&
		file.targetAssetId === target.targetAssetId
	)
}

function invalidAttachment(): TRPCError {
	return new TRPCError({ code: 'BAD_REQUEST', message: MESSAGE_ATTACHMENT_ERROR.invalid })
}

// Every id must be an upload of this author, for this Operation and this fil, not yet joined
// to another Message. A file already joined to `messageId` itself is the replay of the same
// send, accepted.
export async function assertAttachmentsJoinable(
	attachmentIds: string[],
	expected: {
		uploaderId: string
		operationId: string
		target: MessageAudienceTarget
		messageId: string
	},
): Promise<void> {
	if (attachmentIds.length === 0) return
	const files = await db
		.select()
		.from(messageAttachments)
		.where(inArray(messageAttachments.id, attachmentIds))
	if (files.length !== attachmentIds.length) throw invalidAttachment()
	for (const file of files) {
		const usable =
			file.uploaderId === expected.uploaderId &&
			file.operationId === expected.operationId &&
			file.removedAt === null &&
			sameTarget(file, expected.target) &&
			(file.messageId === null || file.messageId === expected.messageId)
		if (!usable) throw invalidAttachment()
	}
}

// Inside the send's transaction, after the Message row exists. Only rows still free are
// taken: a concurrent send that joined one of them first leaves fewer rows, and the whole
// send rolls back.
export async function joinAttachments(
	tx: Transaction,
	attachmentIds: string[],
	messageId: string,
): Promise<void> {
	if (attachmentIds.length === 0) return
	const joined = await tx
		.update(messageAttachments)
		.set({ messageId })
		.where(and(inArray(messageAttachments.id, attachmentIds), isNull(messageAttachments.messageId)))
		.returning({ id: messageAttachments.id })
	if (joined.length !== attachmentIds.length) throw invalidAttachment()
}
