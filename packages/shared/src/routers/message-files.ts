import {
	type SQL,
	and,
	assets,
	assignments,
	count,
	db,
	desc,
	eq,
	gte,
	isNull,
	lt,
	messageAttachments,
	messages,
	not,
	operationMembers,
	sql,
	users,
} from '@faufil/db'
import { isPcRole } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { keysetPage } from '../db-helpers'
import { protectedProcedure } from '../trpc'
import { isPublicLinkServiceUser } from './message-attachment-rows'
import { authorAssetId, messageAuthorColumns } from './message-author-columns'
import { authorAssetJoin, authorRoleJoin } from './message-author-joins'
import { readableThreads } from './message-file-scope'
import { resolveMessageIdentity, toReader } from './message-identity'
import { threadKey } from './message-unread'

// The Fichiers tab of the App Coordination: every photo and PDF joined to a Message of
// the Operation, most recent first, by pages. Exactly the audience of the Messages:
// the counts and sizes follow it too. Never for the public-link visitor.

export const MESSAGE_FILES_PAGE_LIMIT = 60

const fileKindSchema = z.enum(['all', 'image', 'document'])

const filesInputSchema = z.object({
	operationId: z.string().uuid(),
	kind: fileKindSchema.default('all'),
	// The Moyen the author was crewing when the Message was sent.
	assetId: z.string().uuid().optional(),
	// A day in the operator's own time zone, as the client computes it: [from, to).
	from: z.coerce.date().optional(),
	to: z.coerce.date().optional(),
	// A malformed instant is a 400 here, not a failed SQL query.
	cursor: z.object({ sentAt: z.string().datetime(), id: z.string().uuid() }).nullish(),
})

const totalSchema = z.object({ count: z.number().int(), size: z.number().int() })

const messageFileSchema = z.object({
	id: z.string().uuid(),
	messageId: z.string().uuid(),
	mimeType: z.string(),
	size: z.number().int(),
	name: z.string().nullable(),
	width: z.number().int().nullable(),
	height: z.number().int().nullable(),
	sentAt: z.date(),
	// Shown under the photo in the viewer, as in the conversation.
	messageText: z.string(),
	authorName: z.string().nullable(),
	authorAssetId: z.string().uuid().nullable(),
	authorAssetName: z.string().nullable(),
	// Written from the App Coordination: the legend says « Coordination, Marie ».
	fromCoordination: z.boolean(),
	targetType: z.enum(['operation', 'organization', 'team', 'asset']),
	targetOrganizationId: z.string().uuid().nullable(),
	targetTeamId: z.string().uuid().nullable(),
	targetAssetId: z.string().uuid().nullable(),
	// The thread's (fil's) name; null for « Tous ».
	threadLabel: z.string().nullable(),
})
export type MessageFile = z.infer<typeof messageFileSchema>

const isImage = sql`${messageAttachments.mimeType} like 'image/%'`

function kindCondition(kind: z.infer<typeof fileKindSchema>): SQL | undefined {
	if (kind === 'image') return isImage
	if (kind === 'document') return not(isImage)
	return undefined
}

function cursorCondition(cursor: z.infer<typeof filesInputSchema>['cursor']): SQL | undefined {
	if (!cursor) return undefined
	const sentAt = new Date(cursor.sentAt)
	return keysetPage(
		lt(messages.createdAt, sentAt),
		eq(messages.createdAt, sentAt),
		lt(messageAttachments.id, cursor.id),
	)
}

export const listMessageFiles = protectedProcedure
	.input(filesInputSchema)
	.output(
		z.object({
			files: z.array(messageFileSchema),
			nextCursor: z.object({ sentAt: z.string(), id: z.string() }).nullable(),
			totals: z.object({ all: totalSchema, image: totalSchema, document: totalSchema }),
		}),
	)
	.query(async ({ ctx, input }) => {
		if (await isPublicLinkServiceUser(ctx.session.user.id)) {
			throw new TRPCError({ code: 'FORBIDDEN' })
		}
		const identity = await resolveMessageIdentity(ctx.session.user.id, input.operationId)
		const threads = await readableThreads(input.operationId, toReader(identity))

		// Everything but the kind and the page: the chips count what the other filters leave.
		const scope = and(
			eq(messageAttachments.operationId, input.operationId),
			eq(messages.operationId, input.operationId),
			isNull(messageAttachments.removedAt),
			threads.condition,
			input.assetId ? eq(authorAssetId, input.assetId) : undefined,
			input.from ? gte(messages.createdAt, input.from) : undefined,
			input.to ? lt(messages.createdAt, input.to) : undefined,
		)

		const rows = await db
			.select({
				file: messageAttachments,
				sentAt: messages.createdAt,
				messageText: messages.text,
				targetType: messages.targetType,
				targetOrganizationId: messages.targetOrganizationId,
				targetTeamId: messages.targetTeamId,
				targetAssetId: messages.targetAssetId,
				...messageAuthorColumns,
				authorAssetName: assets.name,
			})
			.from(messageAttachments)
			.innerJoin(messages, eq(messages.id, messageAttachments.messageId))
			.leftJoin(users, eq(users.id, messages.authorId))
			.leftJoin(assignments, authorAssetJoin())
			.leftJoin(assets, eq(assets.id, authorAssetId))
			.leftJoin(operationMembers, authorRoleJoin())
			.where(and(scope, kindCondition(input.kind), cursorCondition(input.cursor)))
			.orderBy(desc(messages.createdAt), desc(messageAttachments.id))
			.limit(MESSAGE_FILES_PAGE_LIMIT + 1)

		const page = rows.slice(0, MESSAGE_FILES_PAGE_LIMIT)
		const last = page.at(-1)
		const nextCursor =
			rows.length > MESSAGE_FILES_PAGE_LIMIT && last
				? { sentAt: last.sentAt.toISOString(), id: last.file.id }
				: null

		const sums = await db
			.select({
				image: sql<boolean>`${isImage}`,
				count: count(),
				size: sql<string>`coalesce(sum(${messageAttachments.size}), 0)`,
			})
			.from(messageAttachments)
			.innerJoin(messages, eq(messages.id, messageAttachments.messageId))
			.leftJoin(assignments, authorAssetJoin())
			.where(scope)
			.groupBy(isImage)
		const total = (image: boolean) => {
			const row = sums.find((sum) => sum.image === image)
			return { count: row?.count ?? 0, size: Number(row?.size ?? 0) }
		}
		const image = total(true)
		const document = total(false)

		return {
			files: page.map((row) => ({
				id: row.file.id,
				messageId: row.file.messageId as string,
				mimeType: row.file.mimeType,
				size: row.file.size,
				name: row.file.name,
				width: row.file.width,
				height: row.file.height,
				sentAt: row.sentAt,
				messageText: row.messageText,
				authorName: row.authorName,
				authorAssetId: row.authorAssetId,
				authorAssetName: row.authorAssetName,
				fromCoordination: row.authorWasDescending ?? isPcRole(row.authorRole),
				targetType: row.targetType,
				targetOrganizationId: row.targetOrganizationId,
				targetTeamId: row.targetTeamId,
				targetAssetId: row.targetAssetId,
				threadLabel:
					row.targetType === 'operation' ? null : (threads.labels.get(threadKey(row)) ?? null),
			})),
			nextCursor,
			totals: {
				all: { count: image.count + document.count, size: image.size + document.size },
				image,
				document,
			},
		}
	})
