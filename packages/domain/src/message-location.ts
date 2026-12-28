import { z } from 'zod'

import { formatCoordinates } from './coordinates/coordinate-format'
import { messageJournalText } from './message-attachment'
import { latitudeSchema, longitudeSchema } from './position'
import { MAX_SHORT_TEXT_LENGTH } from './text-bounds'

// The one place a Message may carry: a POI, a Moyen, a bare point or, from the
// field, the author's own position (`self`, « Ma position », which Pause guards), frozen
// at writing (the outbox can hold it for hours). §18: `@` mentions of Moyens,
// a plain marker kept beside the text, never a change of audience or delivery.

export const messageLocationKindSchema = z.enum(['poi', 'asset', 'point', 'self'])
export type MessageLocationKind = z.infer<typeof messageLocationKindSchema>

// What every reader gets. `id` and `name` are null for a point and `self`; `lat`/`lon` are
// null for a Moyen (or, for `self`, an author) in Pause when the message reached the server,
// or without a position yet. `positionAt` (ISO, the reading time) is set for a Moyen or
// `self` with coordinates only.
export const messageLocationSchema = z.object({
	kind: messageLocationKindSchema,
	id: z.string().uuid().nullable(),
	name: z.string().nullable(),
	icon: z.string().nullable(),
	lat: z.number().nullable(),
	lon: z.number().nullable(),
	positionAt: z.string().datetime().nullable(),
})
export type MessageLocation = z.infer<typeof messageLocationSchema>

const nameSchema = z.string().trim().min(1).max(MAX_SHORT_TEXT_LENGTH)
const iconSchema = z.string().max(MAX_SHORT_TEXT_LENGTH).optional()

export const messageLocationInputSchema = z
	.discriminatedUnion('kind', [
		z.object({
			kind: z.literal('poi'),
			id: z.string().uuid(),
			name: nameSchema,
			icon: iconSchema,
			lat: latitudeSchema,
			lon: longitudeSchema,
		}),
		z.object({
			kind: z.literal('asset'),
			id: z.string().uuid(),
			name: nameSchema,
			icon: iconSchema,
			lat: latitudeSchema.optional(),
			lon: longitudeSchema.optional(),
			positionAt: z.string().datetime({ offset: true }).optional(),
		}),
		z.object({ kind: z.literal('point'), lat: latitudeSchema, lon: longitudeSchema }),
		z.object({
			kind: z.literal('self'),
			lat: latitudeSchema.optional(),
			lon: longitudeSchema.optional(),
			positionAt: z.string().datetime({ offset: true }).optional(),
		}),
	])
	.refine(
		(input) =>
			(input.kind !== 'asset' && input.kind !== 'self') ||
			[input.lat, input.lon, input.positionAt].every((value) => value === undefined) ||
			[input.lat, input.lon, input.positionAt].every((value) => value !== undefined),
		{ message: 'lat, lon and positionAt must be supplied together', path: ['lat'] },
	)
export type MessageLocationInput = z.infer<typeof messageLocationInputSchema>

// Always the decimal form, whatever format the reader picked: the label is stored text.
export function decimalCoordinates(lat: number, lon: number): string {
	const formatted = formatCoordinates(lat, lon, 'decimal')
	return formatted.ok ? formatted.text : ''
}

// Stored text, as the ADR words it, whatever the reader's language.
export const SELF_LOCATION_LABEL = 'Ma position'

type LabelledLocation = Pick<MessageLocation, 'kind' | 'name' | 'lat' | 'lon'>

// The text a Message takes when it carries a place and nothing else, so older App Terrain
// builds, search, the preview and the Journal still read it: « Citerne de Laval (44.68240,
// 5.45130) », the coordinates alone for a point, the name alone for a Moyen, « Ma position »
// for `self` (neither position enters the text, nor therefore the Journal).
export function messageLocationLabel(location: LabelledLocation): string {
	const coordinates =
		location.lat !== null && location.lon !== null
			? decimalCoordinates(location.lat, location.lon)
			: null
	if (location.kind === 'self') return SELF_LOCATION_LABEL
	if (location.kind === 'asset') return location.name ?? ''
	if (location.kind === 'point') return coordinates ?? ''
	const name = location.name ?? ''
	return coordinates ? `${name} (${coordinates})` : name
}

// Whether `text` is only the label above, which an app then does not show twice.
export function isMessageLocationLabel(
	text: string,
	location: LabelledLocation | null | undefined,
): boolean {
	return !!location && text.length > 0 && text === messageLocationLabel(location)
}

// And §17: the text becomes optional once a file or a place comes with it.
export function hasMessageContent(input: {
	text: string
	attachmentIds?: string[]
	location?: MessageLocationInput | null
}): boolean {
	return input.text.length > 0 || (input.attachmentIds?.length ?? 0) > 0 || !!input.location
}
export const MESSAGE_CONTENT_ISSUE = {
	message: 'text is required without attachments or a location',
	path: ['text'],
}

// The Message as the Journal writes it: the place's name when the text does not already
// say it, never a Moyen's coordinates, then the count of its files.
export function messageJournalContent(
	text: string,
	attachments: ReadonlyArray<{ mimeType: string }>,
	location: Pick<MessageLocation, 'name'> | null,
): string {
	const name = location?.name
	const withPlace = name && !text.includes(name) ? (text ? `${text} (${name})` : name) : text
	return messageJournalText(withPlace, attachments)
}

export const MAX_MESSAGE_MENTIONS = 20

// The name stays in clear in the text (« @Drone de veille »); the mention
// says where, its span covering what the text shows, `@` included.
export const messageMentionSchema = z.object({
	assetId: z.string().uuid(),
	start: z.number().int().nonnegative(),
	length: z.number().int().positive(),
})
export type MessageMention = z.infer<typeof messageMentionSchema>

export const messageMentionsInputSchema = z
	.array(messageMentionSchema)
	.max(MAX_MESSAGE_MENTIONS)
	.optional()

function byStart(a: MessageMention, b: MessageMention): number {
	return a.start - b.start
}

// Every mention lies inside the text and none overlaps another.
export function mentionsFitText(text: string, mentions: readonly MessageMention[] = []): boolean {
	let end = 0
	for (const mention of [...mentions].sort(byStart)) {
		if (mention.start < end || mention.start + mention.length > text.length) return false
		end = mention.start + mention.length
	}
	return true
}
export const MENTIONS_ISSUE = {
	message: 'mentions must lie inside the text without overlapping',
	path: ['mentions'],
}

// Writes `newName` in place of every mention of `assetId` (keeping
// the `@` the span starts with), and moves the mentions that follow by the length change.
export function renameMentionedAsset(
	text: string,
	mentions: readonly MessageMention[],
	assetId: string,
	newName: string,
): { text: string; mentions: MessageMention[] } {
	let shift = 0
	let result = text
	const moved: MessageMention[] = []
	for (const mention of [...mentions].sort(byStart)) {
		const start = mention.start + shift
		if (mention.assetId !== assetId) {
			moved.push({ ...mention, start })
			continue
		}
		const written = (result.startsWith('@', start) ? '@' : '') + newName
		result = result.slice(0, start) + written + result.slice(start + mention.length)
		shift += written.length - mention.length
		moved.push({ assetId, start, length: written.length })
	}
	return { text: result, mentions: moved }
}
