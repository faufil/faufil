import {
	and,
	assets,
	assignments,
	db,
	desc,
	eq,
	inArray,
	isNull,
	messageReads,
	messages,
	operationMembers,
	operationOrganizations,
	organizations,
	teams,
	users,
} from '@faufil/db'
import {
	type LogEntryLevel,
	MESSAGE_ATTACHMENT_ERROR,
	type MessageAudienceTarget,
	type MessageTargetType,
	canReadMessage,
	canWriteMessage,
	createMessageInputSchema,
	dataOriginSchema,
	generateId,
	messageJournalContent,
	messageSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationEditScope } from '../authorization'
import { runInBackground } from '../background-task'
import { requireRow } from '../db-helpers'
import { LOG_EVENT_CODE_LEVEL } from '../log-levels'
import { replyToMessage } from '../meshcore/replies'
import { resolveSendWrittenAt } from '../message-written-at'
import { withAuthorImage } from '../profile-image'
import { realtimeEventBus } from '../realtime-events'
import { logSystemEvent } from '../system-journal'
import { protectedProcedure, router } from '../trpc'
import { removeAttachment } from './message-attachment-removal'
import {
	assertAttachmentsJoinable,
	isPublicLinkServiceUser,
	joinAttachments,
	withAttachments,
} from './message-attachment-rows'
import { authorAssetJoin, authorRoleJoin } from './message-author-joins'
import { listMessageFiles } from './message-files'
import {
	type MessageIdentity,
	resolveMessageIdentity,
	resolveMessageIdentityOrNull,
	toReader,
} from './message-identity'
import {
	MESSAGE_LIST_PAGE_LIMIT,
	messageListCursorCondition,
	messageListPageInputSchema,
} from './message-list-pagination'
import { resolveSendContent } from './message-location-send'
import { lastMessageByThread, messageRowColumns, withDescending } from './message-rows'
import { assertFieldRepliesEnabled, assertReplyReadable, resolveSendPosition } from './message-send'
import { emitMessageRead, resolveTargetFromRow } from './message-thread-access'
import { markThreadRead, threadKey, unreadCountsByThread } from './message-unread'

// The single Message router. Read the ADR and CONTEXT.md's Message entry before
// touching this file: the audience/write rules below are those decisions made executable.

// The caller's identity (message-identity.ts), re-exported for the modules that read it here.
export { type MessageIdentity, resolveMessageIdentity, resolveMessageIdentityOrNull, toReader }
export { resolveTargetFromRow }

// Validates a *desired* target against the Operation (BAD_REQUEST if the
// Organization/Team/Asset isn't actually part of it — same guard
// `broadcast.create` used to run) and resolves its owning Organization in the
// same pass. Distinct from `resolveTargetFromRow` above, which trusts an
// already-persisted row.
export async function resolveAndValidateTarget(
	operationId: string,
	input: {
		targetType: MessageTargetType
		targetOrganizationId?: string
		targetTeamId?: string
		targetAssetId?: string
	},
): Promise<MessageAudienceTarget> {
	if (input.targetType === 'operation') {
		return {
			targetType: 'operation',
			targetOrganizationId: null,
			targetTeamId: null,
			targetAssetId: null,
			ownerOrganizationId: null,
		}
	}
	if (input.targetType === 'organization') {
		const targetOrganizationId = input.targetOrganizationId as string
		const [participant] = await db
			.select()
			.from(operationOrganizations)
			.where(
				and(
					eq(operationOrganizations.operationId, operationId),
					eq(operationOrganizations.organizationId, targetOrganizationId),
				),
			)
		if (!participant) {
			throw new TRPCError({
				code: 'BAD_REQUEST',
				message: 'Organization is not part of this Operation',
			})
		}
		return {
			targetType: 'organization',
			targetOrganizationId,
			targetTeamId: null,
			targetAssetId: null,
			ownerOrganizationId: targetOrganizationId,
		}
	}
	if (input.targetType === 'team') {
		const targetTeamId = input.targetTeamId as string
		const [team] = await db.select().from(teams).where(eq(teams.id, targetTeamId))
		if (!team || team.operationId !== operationId) {
			throw new TRPCError({ code: 'BAD_REQUEST', message: 'Team is not part of this Operation' })
		}
		return {
			targetType: 'team',
			targetOrganizationId: null,
			targetTeamId,
			targetAssetId: null,
			ownerOrganizationId: team.organizationId,
		}
	}
	const targetAssetId = input.targetAssetId as string
	const [asset] = await db.select().from(assets).where(eq(assets.id, targetAssetId))
	if (!asset || asset.operationId !== operationId) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'Asset is not part of this Operation' })
	}
	return {
		targetType: 'asset',
		targetOrganizationId: null,
		targetTeamId: null,
		targetAssetId,
		ownerOrganizationId: asset.organizationId,
	}
}

function targetEqConditions(target: MessageAudienceTarget) {
	const conditions = [eq(messages.targetType, target.targetType)]
	if (target.targetType === 'organization') {
		conditions.push(eq(messages.targetOrganizationId, target.targetOrganizationId as string))
	} else if (target.targetType === 'team') {
		conditions.push(eq(messages.targetTeamId, target.targetTeamId as string))
	} else if (target.targetType === 'asset') {
		conditions.push(eq(messages.targetAssetId, target.targetAssetId as string))
	}
	return conditions
}

// A descending message's TAK level goes up one rung when `urgent`, the one
// exception to the rule "level is derived from code alone" (`LogSystemEventInput.level`).
function bumpLevel(level: LogEntryLevel): LogEntryLevel {
	return String(Math.min(5, Number(level) + 1)) as LogEntryLevel
}

const messageRowSchema = messageSchema.extend({
	authorName: z.string().nullable(),
	authorImage: z.string().nullable(),
	origin: dataOriginSchema, // Internet, SMS or beacon
})

const messageListInputSchema = z.discriminatedUnion('kind', [
	z.object({
		operationId: z.string().uuid(),
		kind: z.literal('target'),
		targetType: z.enum(['operation', 'organization', 'team', 'asset']),
		targetOrganizationId: z.string().uuid().optional(),
		targetTeamId: z.string().uuid().optional(),
		targetAssetId: z.string().uuid().optional(),
		cursor: messageListPageInputSchema.shape.cursor,
	}),
	// App Terrain's fused stream (#C) — "everything currently addressed to me",
	// merging what used to be Diffusions + Messages reçus into one flow with no
	// tab to pick.
	z
		.object({ operationId: z.string().uuid(), kind: z.literal('mine') })
		.merge(messageListPageInputSchema),
])

export const messageRouter = router({
	// The list of fils visible to the caller: "Tous" always, the Organization fil only in a
	// multi-Organization Operation, a fil per Team and per Asset the caller can read.
	threads: protectedProcedure
		// Without `unreadScope`, the field's rule (every readable message not
		// written by the caller), so App Terrain builds already installed are fixed;
		// the App PC asks for 'ascending' explicitly.
		.input(
			z.object({
				operationId: z.string().uuid(),
				unreadScope: z.enum(['field', 'ascending']).optional(),
			}),
		)
		.output(
			z.array(
				z.object({
					targetType: z.enum(['operation', 'organization', 'team', 'asset']),
					targetOrganizationId: z.string().uuid().nullable(),
					targetTeamId: z.string().uuid().nullable(),
					targetAssetId: z.string().uuid().nullable(),
					label: z.string(),
					lastMessage: messageRowSchema.nullable(),
					unreadCount: z.number().int(),
				}),
			),
		)
		.query(async ({ ctx, input }) => {
			const identity = await resolveMessageIdentity(ctx.session.user.id, input.operationId)
			const reader = toReader(identity)

			const candidates: Array<{ target: MessageAudienceTarget; label: string }> = [
				{
					target: {
						targetType: 'operation',
						targetOrganizationId: null,
						targetTeamId: null,
						targetAssetId: null,
						ownerOrganizationId: null,
					},
					label: 'operation',
				},
			]

			const participants = await db
				.select({ organizationId: operationOrganizations.organizationId, name: organizations.name })
				.from(operationOrganizations)
				.innerJoin(organizations, eq(organizations.id, operationOrganizations.organizationId))
				.where(eq(operationOrganizations.operationId, input.operationId))
			// The Organization fil would be an exact duplicate of "Tous" in a
			// mono-Organization Operation — omitted entirely there.
			if (participants.length >= 2) {
				for (const participant of participants) {
					candidates.push({
						target: {
							targetType: 'organization',
							targetOrganizationId: participant.organizationId,
							targetTeamId: null,
							targetAssetId: null,
							ownerOrganizationId: participant.organizationId,
						},
						label: participant.name,
					})
				}
			}

			const operationTeams = await db
				.select()
				.from(teams)
				.where(eq(teams.operationId, input.operationId))
			for (const team of operationTeams) {
				candidates.push({
					target: {
						targetType: 'team',
						targetOrganizationId: null,
						targetTeamId: team.id,
						targetAssetId: null,
						ownerOrganizationId: team.organizationId,
					},
					label: team.name,
				})
			}

			// An archived temporary Moyen is hidden from the Operation's
			// active list; its fil isn't offered here either.
			const operationAssets = await db
				.select()
				.from(assets)
				.where(and(eq(assets.operationId, input.operationId), isNull(assets.archivedAt)))
			for (const asset of operationAssets) {
				candidates.push({
					target: {
						targetType: 'asset',
						targetOrganizationId: null,
						targetTeamId: null,
						targetAssetId: asset.id,
						ownerOrganizationId: asset.organizationId,
					},
					label: asset.name,
				})
			}

			const visible = candidates.filter((candidate) => canReadMessage(candidate.target, reader))
			// One aggregated query for every fil of the Operation.
			const unreadByThread = await unreadCountsByThread(
				ctx.session.user.id,
				input.operationId,
				input.unreadScope ?? 'field',
			)
			const hideNames = await isPublicLinkServiceUser(ctx.session.user.id)

			// One query for the last Message of every fil, one for their files.
			const lastByThread = await lastMessageByThread(input.operationId, hideNames)
			const lastMessages = await withAttachments(
				visible.flatMap(({ target }) => lastByThread.get(threadKey(target)) ?? []),
				{ hideNames },
			)
			const lastById = new Map(lastMessages.map((message) => [message.id, message]))

			return visible.map(({ target, label }) => {
				const key = threadKey(target)
				const lastRow = lastByThread.get(key)
				return {
					targetType: target.targetType,
					targetOrganizationId: target.targetOrganizationId,
					targetTeamId: target.targetTeamId,
					targetAssetId: target.targetAssetId,
					label,
					lastMessage: lastRow ? (lastById.get(lastRow.id) ?? null) : null,
					unreadCount: unreadByThread.get(key) ?? 0,
				}
			})
		}),

	// One fil's history (`kind: 'target'`), or (App Terrain's fused stream) every fil currently
	// addressed to the caller merged and time-ordered (`kind: 'mine'`).
	list: protectedProcedure
		.input(messageListInputSchema)
		.output(z.array(messageRowSchema))
		.query(async ({ ctx, input }) => {
			const identity = await resolveMessageIdentity(ctx.session.user.id, input.operationId)
			const reader = toReader(identity)
			const hideNames = await isPublicLinkServiceUser(ctx.session.user.id)

			if (input.kind === 'target') {
				const target = await resolveAndValidateTarget(input.operationId, input)
				if (!canReadMessage(target, reader)) throw new TRPCError({ code: 'FORBIDDEN' })

				const targetRows = await db
					.select(messageRowColumns)
					.from(messages)
					.leftJoin(users, eq(users.id, messages.authorId))
					.leftJoin(assignments, authorAssetJoin())
					.leftJoin(operationMembers, authorRoleJoin())
					.where(
						and(
							eq(messages.operationId, input.operationId),
							...targetEqConditions(target),
							messageListCursorCondition(input.cursor),
						),
					)
					// Most recent page first, reversed back to chronological
					// order below (see `message-list-pagination.ts`).
					.orderBy(desc(messages.createdAt), desc(messages.id))
					.limit(MESSAGE_LIST_PAGE_LIMIT)
				const pageRows = targetRows.map((row) => withDescending(withAuthorImage(row, hideNames)))
				return withAttachments(pageRows.reverse(), { hideNames })
			}

			// `kind === 'mine'` — the most recent page of Messages for the Operation,
			// filtered in application code through the exact same `canReadMessage`
			// every other path uses ("one pure function, shared
			// everywhere"). Fetching-then-filtering, not filtering in SQL, can
			// under-fill the page on a busy multi-Team Operation — an accepted
			// limit for this backend socle, not addressed by this ticket.
			const rows = await db
				.select({
					...messageRowColumns,
					teamOrganizationId: teams.organizationId,
					assetOrganizationId: assets.organizationId,
				})
				.from(messages)
				.leftJoin(users, eq(users.id, messages.authorId))
				.leftJoin(teams, eq(teams.id, messages.targetTeamId))
				.leftJoin(assets, eq(assets.id, messages.targetAssetId))
				.leftJoin(assignments, authorAssetJoin())
				.leftJoin(operationMembers, authorRoleJoin())
				.where(
					and(
						eq(messages.operationId, input.operationId),
						messageListCursorCondition(input.cursor),
					),
				)
				.orderBy(desc(messages.createdAt), desc(messages.id))
				.limit(MESSAGE_LIST_PAGE_LIMIT)

			const readable = rows
				.filter((row) => {
					const ownerOrganizationId =
						row.targetType === 'organization'
							? row.targetOrganizationId
							: row.targetType === 'team'
								? row.teamOrganizationId
								: row.targetType === 'asset'
									? row.assetOrganizationId
									: null
					return canReadMessage(
						{
							targetType: row.targetType,
							targetOrganizationId: row.targetOrganizationId,
							targetTeamId: row.targetTeamId,
							targetAssetId: row.targetAssetId,
							ownerOrganizationId,
						},
						reader,
					)
				})
				.map(({ teamOrganizationId, assetOrganizationId, ...row }) =>
					withDescending(withAuthorImage(row, hideNames)),
				)
				.reverse()
			return withAttachments(readable, { hideNames })
		}),

	send: protectedProcedure
		.input(createMessageInputSchema)
		.output(messageRowSchema)
		.mutation(async ({ ctx, input }) => {
			const identity = await resolveMessageIdentity(ctx.session.user.id, input.operationId)
			const target = await resolveAndValidateTarget(input.operationId, input)

			await assertReplyReadable(input, toReader(identity), resolveTargetFromRow)

			if (
				!canWriteMessage(target, {
					role: identity.role,
					organizationId: identity.organizationId,
					teamId: identity.teamId,
					assetId: identity.assetId,
					hasActiveAssignment: identity.hasActiveAssignment,
				})
			) {
				throw new TRPCError({ code: 'FORBIDDEN' })
			}

			await assertFieldRepliesEnabled(identity.role, input.operationId)

			const authorOrganizationId = identity.organizationId
			if (!authorOrganizationId) {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: 'Caller has no Organization to send a Message as',
				})
			}

			const position = await resolveSendPosition(input, identity.assetId)
			const writtenAt = await resolveSendWrittenAt(input.operationId, input.heldForMs)
			const content = await resolveSendContent(input, { ...identity, userId: ctx.session.user.id })

			// A client-fixed id makes a resend after an app kill the same row.
			const id = input.id ?? generateId()
			const attachmentIds = [...new Set(input.attachmentIds ?? [])]
			await assertAttachmentsJoinable(attachmentIds, {
				uploaderId: ctx.session.user.id,
				operationId: input.operationId,
				target,
				messageId: id,
			})
			// The Message and the join of its files land together or not at all.
			const isReplay = await db.transaction(async (tx) => {
				const inserted = await tx
					.insert(messages)
					.values({
						id,
						operationId: input.operationId,
						targetType: target.targetType,
						targetOrganizationId: target.targetOrganizationId,
						targetTeamId: target.targetTeamId,
						targetAssetId: target.targetAssetId,
						authorId: ctx.session.user.id,
						authorOrganizationId,
						urgent: input.urgent ?? false,
						replyToMessageId: input.replyToMessageId ?? null,
						...content, // text, location and mentions (§18)
						...position,
						writtenAt,
					})
					// The replay case: a resend is the same send reaching us twice, not an edit.
					.onConflictDoNothing({ target: messages.id })
					.returning({ id: messages.id })
				if (inserted.length === 0) return true
				await joinAttachments(tx, attachmentIds, id)
				return false
			})

			const [selectedRow] = await db
				.select(messageRowColumns)
				.from(messages)
				.innerJoin(users, eq(users.id, messages.authorId))
				.leftJoin(assignments, authorAssetJoin())
				.leftJoin(operationMembers, authorRoleJoin())
				.where(eq(messages.id, id))
			const insertedRow = requireRow(selectedRow)

			// Two Journal codes, one per direction: the PC's own (ADMIN/EDITOR)
			// vs the field's (MEMBER/ACTEUR). The row's `isDescending` is the
			// same discriminant, made visible to clients (App Terrain's notification filter).
			const [row] = await withAttachments([withDescending(withAuthorImage(insertedRow))], {
				hideNames: false,
			})
			if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })

			// A supplied id that collides with a Message of another Operation is NOT a
			// replay — refuse rather than return it, same guard as poi.create's own.
			if (isReplay && row.operationId !== input.operationId) {
				throw new TRPCError({ code: 'CONFLICT', message: 'Message id already used elsewhere.' })
			}

			// A replay names the same files as the send it repeats, or it is another send.
			const sameFiles = (ids: string[]) =>
				[...ids].sort().join() === [...attachmentIds].sort().join()
			if (isReplay && !sameFiles(row.attachments.map((file) => file.id))) {
				throw new TRPCError({ code: 'CONFLICT', message: MESSAGE_ATTACHMENT_ERROR.invalid })
			}

			// A genuine replay returns the existing message and stops here: re-emitting and
			// re-logging would turn one send into two events for every reader of the fil.
			if (isReplay) return row

			realtimeEventBus.emit('event', { type: 'message.created', ...row })
			void runInBackground('meshcore.reply', { messageId: row.id }, () => replyToMessage(row))

			logSystemEvent({
				operationId: row.operationId,
				actorId: ctx.session.user.id,
				code: row.isDescending ? 'MESSAGE_SENT' : 'UPSTREAM_MESSAGE_SENT',
				description: `${row.authorName}: ${messageJournalContent(row.text, row.attachments, row.location)}`,
				visibility: 'ORGANIZATION',
				targetType: 'message',
				targetId: row.id,
				occurredAt: row.writtenAt, // The Journal places it at the writing
				level:
					row.isDescending && row.urgent ? bumpLevel(LOG_EVENT_CODE_LEVEL.MESSAGE_SENT) : undefined,
			})

			return row
		}),

	// Systematic per-recipient read receipt, silent; `onConflictDoNothing` keeps the first
	// `readAt`. Only for whoever may read the fil, the same check as `markThreadRead`.
	markRead: protectedProcedure
		.input(z.object({ messageId: z.string().uuid() }))
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const [existing] = await db.select().from(messages).where(eq(messages.id, input.messageId))
			if (!existing) throw new TRPCError({ code: 'NOT_FOUND' })
			const identity = await resolveMessageIdentity(ctx.session.user.id, existing.operationId)
			const target = await resolveTargetFromRow(existing)
			if (!canReadMessage(target, toReader(identity))) throw new TRPCError({ code: 'FORBIDDEN' })

			const inserted = await db
				.insert(messageReads)
				.values({ id: generateId(), messageId: input.messageId, userId: ctx.session.user.id })
				.onConflictDoNothing()
				.returning({ id: messageReads.id })
			if (inserted.length > 0) emitMessageRead(existing.operationId, existing)
		}),

	// Marks, for the caller only, every unread ascending message of one
	// fil read in one call. Same read rights as `list`'s `kind: 'target'`.
	markThreadRead: protectedProcedure
		.input(
			z.object({
				operationId: z.string().uuid(),
				targetType: z.enum(['operation', 'organization', 'team', 'asset']),
				targetOrganizationId: z.string().uuid().optional(),
				targetTeamId: z.string().uuid().optional(),
				targetAssetId: z.string().uuid().optional(),
			}),
		)
		.output(z.void())
		.mutation(async ({ ctx, input }) => {
			const identity = await resolveMessageIdentity(ctx.session.user.id, input.operationId)
			const target = await resolveAndValidateTarget(input.operationId, input)
			if (!canReadMessage(target, toReader(identity))) throw new TRPCError({ code: 'FORBIDDEN' })
			const userId = ctx.session.user.id
			if (await markThreadRead(userId, input.operationId, targetEqConditions(target))) {
				emitMessageRead(input.operationId, target) // One event for the whole fil
			}
		}),

	// Per-recipient read indicator, aggregated by Moyen (a Moyen is "read" as soon as one of its
	// current crew has read it), detail by person still available. The recipient set is computed
	// live from the target's *current* Assets, not a guest list snapshotted at send time: same
	// "who could have read this is a live question" precedent as the former `broadcast.recipients`.
	recipients: protectedProcedure
		.input(z.object({ messageId: z.string().uuid() }))
		.output(
			z.array(
				z.object({
					assetId: z.string().uuid(),
					assetName: z.string(),
					read: z.boolean(),
					readers: z.array(
						z.object({ userId: z.string(), userName: z.string(), readAt: z.date() }),
					),
				}),
			),
		)
		.query(async ({ ctx, input }) => {
			const [message] = await db.select().from(messages).where(eq(messages.id, input.messageId))
			if (!message) throw new TRPCError({ code: 'NOT_FOUND' })
			await requireOperationEditScope(
				ctx.session,
				message.operationId,
				message.authorOrganizationId,
			)

			let recipientAssets: Array<{ id: string; name: string }>
			if (message.targetType === 'asset' && message.targetAssetId) {
				recipientAssets = await db
					.select({ id: assets.id, name: assets.name })
					.from(assets)
					.where(eq(assets.id, message.targetAssetId))
			} else if (message.targetType === 'team' && message.targetTeamId) {
				recipientAssets = await db
					.select({ id: assets.id, name: assets.name })
					.from(assets)
					.where(eq(assets.teamId, message.targetTeamId))
			} else if (message.targetType === 'organization' && message.targetOrganizationId) {
				recipientAssets = await db
					.select({ id: assets.id, name: assets.name })
					.from(assets)
					.where(
						and(
							eq(assets.operationId, message.operationId),
							eq(assets.organizationId, message.targetOrganizationId),
						),
					)
			} else {
				recipientAssets = await db
					.select({ id: assets.id, name: assets.name })
					.from(assets)
					.where(eq(assets.operationId, message.operationId))
			}

			const reads = await db
				.select({ userId: messageReads.userId, userName: users.name, readAt: messageReads.readAt })
				.from(messageReads)
				.innerJoin(users, eq(users.id, messageReads.userId))
				.where(eq(messageReads.messageId, input.messageId))
			const readByUserId = new Map(reads.map((read) => [read.userId, read]))

			// The current crew of every recipient Moyen in one query.
			const crew =
				recipientAssets.length === 0
					? []
					: await db
							.select({ assetId: assignments.assetId, userId: assignments.userId })
							.from(assignments)
							.where(
								and(
									inArray(
										assignments.assetId,
										recipientAssets.map((asset) => asset.id),
									),
									isNull(assignments.endedAt),
								),
							)

			const crewByAsset = new Map<string, string[]>()
			for (const member of crew) {
				if (!member.assetId || !member.userId) continue
				crewByAsset.set(member.assetId, [...(crewByAsset.get(member.assetId) ?? []), member.userId])
			}

			return recipientAssets.map((asset) => {
				const readers = (crewByAsset.get(asset.id) ?? [])
					.map((userId) => readByUserId.get(userId))
					.filter((read): read is NonNullable<typeof read> => read !== undefined)
				return { assetId: asset.id, assetName: asset.name, read: readers.length > 0, readers }
			})
		}),

	// An Admin removes one file of a Message.
	removeAttachment,
	// The Fichiers tab: every file of the Messages the caller may read.
	files: listMessageFiles,
	// No dedicated subscribe procedure — the App PC consumes `message.*` off the generic
	// `realtime.subscribe` channel; App Terrain off `realtime.subscribeField`,
	// which re-checks audience per event (`message-thread-access.ts`).
})
