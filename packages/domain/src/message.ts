import { z } from 'zod'

import * as attachment from './message-attachment'
import * as location from './message-location'
import type { OperationRole } from './operation-membership'
import { MAX_LONG_TEXT_LENGTH } from './text-bounds'

export { WRITTEN_AT_GAP_MS, isWrittenAtShown, resolveWrittenAt } from './message-written-time'
export * from './message-location'

// One Message with a target and an optional quoted reply, in place of
// three former messaging systems. The field's write door is fixed to three
// channels (own Moyen, own Équipe, "Tous", see `canWriteMessage` below), presented as
// App Terrain tabs: the open tab *is* the target, so there is no recipient picker.
export const messageTargetTypeSchema = z.enum(['operation', 'organization', 'team', 'asset'])
export type MessageTargetType = z.infer<typeof messageTargetTypeSchema>

export const messageSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	targetType: messageTargetTypeSchema,
	// Exactly one of the three is set per `targetType`, none for `operation`.
	targetOrganizationId: z.string().uuid().nullable(),
	targetTeamId: z.string().uuid().nullable(),
	targetAssetId: z.string().uuid().nullable(),
	authorId: z.string().nullable(), // Null once the author's account is gone
	// The author's reference Organization at send time, independent of `targetOrganizationId`.
	authorOrganizationId: z.string().uuid(),
	urgent: z.boolean(),
	replyToMessageId: z.string().uuid().nullable(),
	// Unbounded on read (see log-entry.ts's `logEntrySchema.content`): the cap guards new
	// writes only. Empty for a Message of attachments only.
	text: z.string(),
	// Where the message was written (the location SDK's cached
	// reading, never a fresh fix) and that reading's own timestamp, distinct
	// from `createdAt` (the offline outbox can hold a message for hours).
	// Always both-or-neither: a PC-authored message, a legacy outbox
	// entry, and a message written from a Moyen in Pause (§5, enforced
	// server-side regardless of what the client sent) all carry neither.
	lat: z.number().nullable(),
	lon: z.number().nullable(),
	capturedAt: z.date().nullable(),
	createdAt: z.date(), // arrival on the server: fils, unread counts and receipts order by it
	writtenAt: z.date().nullable(), // Null when unknown (`resolveWrittenAt`)
	// The Moyen the author was crewing when writing, for the map
	// bubble. Not a snapshot column: resolved live against Assignment history at
	// `writtenAt ?? createdAt` (the `startedAt ≤ T AND (endedAt IS NULL OR
	// endedAt > T)` predicate of `replay.stateAt`). Assignment history is immutable,
	// so re-deriving it later is exact. `null` for a PC message and for the rare row
	// whose author had no active Assignment at that time.
	authorAssetId: z.string().uuid().nullable(),
	// The model's own discriminant ("the PC's own vs the field's"), made
	// visible to clients: `true` when the author currently holds ADMIN/EDITOR.
	// Not a snapshot — re-derived live from the author's current Operation Role
	// on every read, same as `canReadMessage`/`canWriteMessage` never snapshot
	// identity either. One consumer: App Terrain's notification filter (only
	// a descending message ever alerts another device). The other former
	// consumer is gone, the reply composer's citation-widened
	// audience — "Répondre" is a plain context quote now, it decides nothing.
	isDescending: z.boolean(),
	// The retention sweep removed the author: read « Nom retiré », not « Compte supprimé ».
	authorNameRemoved: z.boolean(),
	attachments: z.array(attachment.messageAttachmentSchema), // Same audience as the Message
	location: location.messageLocationSchema.nullable(), // Frozen at writing
	mentions: z.array(location.messageMentionSchema), // A marker only
})
export type Message = z.infer<typeof messageSchema>

export const createMessageInputSchema = z
	.object({
		// Chosen by the client (like poi.create's) so the field outbox can
		// resend a message whose outcome an app kill left unknown: the resend lands on the same
		// row. Optional, the server generates one otherwise.
		id: z.string().uuid().optional(),
		operationId: z.string().uuid(),
		targetType: messageTargetTypeSchema,
		targetOrganizationId: z.string().uuid().optional(),
		targetTeamId: z.string().uuid().optional(),
		targetAssetId: z.string().uuid().optional(),
		text: z.string().max(MAX_LONG_TEXT_LENGTH).default(''), // optional with a file or a place
		attachmentIds: attachment.messageAttachmentIdsSchema,
		location: location.messageLocationInputSchema.optional(),
		mentions: location.messageMentionsInputSchema, // Omitted by older clients
		urgent: z.boolean().optional(),
		replyToMessageId: z.string().uuid().optional(),
		// The location SDK's cached reading at compose time, kept through the
		// outbox. All-or-nothing, omitted by the App PC and by App Terrain
		// without a reading yet. The server drops it when the Moyen is in Pause (§5).
		lat: z.number().optional(),
		lon: z.number().optional(),
		capturedAt: z.coerce.date().optional(),
		heldForMs: z.number().optional(), // Any value passes, `resolveWrittenAt` judges it
	})
	.refine(location.hasMessageContent, location.MESSAGE_CONTENT_ISSUE)
	.refine((input) => location.mentionsFitText(input.text, input.mentions), location.MENTIONS_ISSUE)
	.refine((input) => input.targetType !== 'organization' || !!input.targetOrganizationId, {
		message: 'targetOrganizationId is required when targetType is "organization"',
		path: ['targetOrganizationId'],
	})
	.refine((input) => input.targetType !== 'team' || !!input.targetTeamId, {
		message: 'targetTeamId is required when targetType is "team"',
		path: ['targetTeamId'],
	})
	.refine((input) => input.targetType !== 'asset' || !!input.targetAssetId, {
		message: 'targetAssetId is required when targetType is "asset"',
		path: ['targetAssetId'],
	})
	.refine(
		(input) =>
			(input.lat === undefined && input.lon === undefined && input.capturedAt === undefined) ||
			(input.lat !== undefined && input.lon !== undefined && input.capturedAt !== undefined),
		{ message: 'lat, lon and capturedAt must be supplied together', path: ['lat'] },
	)
export type CreateMessageInput = z.infer<typeof createMessageInputSchema>

// Systematic per-recipient read receipt — one row per person,
// the PC's own display aggregates it by Moyen. Descending messages only.
export const messageReadSchema = z.object({
	id: z.string().uuid(),
	messageId: z.string().uuid(),
	userId: z.string(),
	readAt: z.date(),
})
export type MessageRead = z.infer<typeof messageReadSchema>

// The audience a Message reaches, resolved from its target plus
// the reader's role, with no standalone visibility attribute (that
// design is gone). `ownerOrganizationId` is the Organization owning the
// `team`/`asset` target (a Team/Asset always belongs to exactly one) —
// resolved by the caller via a join, since the row itself only ever stores
// one of the three target ids. For an `organization` target it equals
// `targetOrganizationId`.
export interface MessageAudienceTarget {
	targetType: MessageTargetType
	targetOrganizationId: string | null
	targetTeamId: string | null
	targetAssetId: string | null
	ownerOrganizationId: string | null
}

// The reader's own resolved identity for this Operation: their Operation Role
// plus the Organization/Team/Asset of their currently active Assignment, if
// any (field), falling back to their Operation Role's reference Organization
// (PC) — exactly what the former `resolveAudience` computed for Broadcast.
export interface MessageAudienceReader {
	role: OperationRole
	organizationId: string | null
	teamId: string | null
	assetId: string | null
}

// One pure function, shared by the router's `threads`/`list`, `recipients`,
// and the field's merged realtime channel (`subscribeField`) — so the three
// can never independently drift on who gets to read what (same "single
// implementation, reused everywhere" precedent as the former
// `isBroadcastVisibleToCaller`).
export function canReadMessage(
	target: MessageAudienceTarget,
	reader: MessageAudienceReader,
): boolean {
	if (reader.role === 'ADMIN') return true
	if (target.targetType === 'operation') return true
	if (target.targetType === 'organization') {
		return reader.organizationId !== null && reader.organizationId === target.targetOrganizationId
	}
	// The PC (Éditeur/Observateur — read is identical for the two, only write
	// tells them apart, see `canWriteMessage`) reaches every team/asset fil of
	// their own Organization. A field Membre/Acteur does NOT get this
	// org-wide reach merely by sharing an Organization — they fall through to
	// the exact team/asset match below ("un message de terrain
	// ne peut donc structurellement pas atteindre une autre équipe").
	if (
		(reader.role === 'EDITOR' || reader.role === 'OBSERVER') &&
		reader.organizationId !== null &&
		reader.organizationId === target.ownerOrganizationId
	) {
		return true
	}
	if (target.targetType === 'team') {
		return reader.teamId !== null && reader.teamId === target.targetTeamId
	}
	return reader.assetId !== null && reader.assetId === target.targetAssetId
}

// The writer's own resolved identity — role, reference Organization, current
// Team/Asset (if any) and whether that Assignment is currently active.
// `teamId` is the Équipe of the writer's current Moyen — needed
// to check the "Mon équipe" channel below, resolved by the caller exactly like
// `assetId` (`resolveMessageIdentity`'s reader already carries it, see
// `toReader`).
export interface MessageAudienceWriter {
	role: OperationRole
	organizationId: string | null
	teamId: string | null
	assetId: string | null
	hasActiveAssignment: boolean
}

// The model's own direction test ("PC" = ADMIN/EDITOR), exported so the
// router's `isDescending` (messageSchema's own field) can share
// one definition instead of drifting independently if the PC role set ever
// changes.
export function isPcRole(role: OperationRole | null): boolean {
	return role === 'ADMIN' || role === 'EDITOR'
}

// The write table: unlike reading, writing
// was never derived from "same target, any direction" — a field Membre/Acteur
// writes into a fixed, small set of fils regardless of what they can read.
// The citation-inherited audience is gone: the App
// Terrain composer now presents three fixed channels (own Moyen, own Équipe,
// "Tous") derived straight from the writer's Assignment, and the open channel
// *is* the target — there is no longer a widening path through "Répondre".
// An Éditeur writes in the fils of their own Organization, never "Tous".
function canEditorWrite(target: MessageAudienceTarget, writer: MessageAudienceWriter): boolean {
	if (target.targetType === 'operation') return false
	const owner =
		target.targetType === 'organization' ? target.targetOrganizationId : target.ownerOrganizationId
	return writer.organizationId !== null && writer.organizationId === owner
}

// A crew member writes in their own Moyen, their own Équipe and "Tous", nowhere else.
function canCrewWrite(target: MessageAudienceTarget, writer: MessageAudienceWriter): boolean {
	if (!writer.hasActiveAssignment) return false
	if (target.targetType === 'operation') return true
	if (target.targetType === 'asset') {
		return writer.assetId !== null && writer.assetId === target.targetAssetId
	}
	if (target.targetType === 'team') {
		return writer.teamId !== null && writer.teamId === target.targetTeamId
	}
	return false // Never an Organization fil.
}

export function canWriteMessage(
	target: MessageAudienceTarget,
	writer: MessageAudienceWriter,
): boolean {
	if (writer.role === 'ADMIN') return true
	if (writer.role === 'EDITOR') return canEditorWrite(target, writer)
	if (writer.role === 'MEMBER' || writer.role === 'ACTEUR') return canCrewWrite(target, writer)
	return false // OBSERVER writes nowhere.
}
