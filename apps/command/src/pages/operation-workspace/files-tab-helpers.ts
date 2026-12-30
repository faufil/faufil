import { z } from 'zod'

import { INTERNET_ORIGIN, type MessageAttachment, isImageAttachmentType } from '@faufil/domain'

import type { RouterOutputs } from '@/lib/trpc'

import type { MessageRow } from './messages-row-types'

// The Fichiers tab's filters, kept in the address; an invalid value falls back to « all ».

export type MessageFileRow = RouterOutputs['message']['files']['files'][number]
export type FilesTotals = RouterOutputs['message']['files']['totals']

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export const filesSearchSchema = z.object({
	files: z.enum(['image', 'document']).optional().catch(undefined),
	fileAsset: z.string().uuid().optional().catch(undefined),
	fileDay: z
		.union([z.enum(['today', 'yesterday']), z.string().regex(DAY_PATTERN)])
		.optional()
		.catch(undefined),
})
export type FilesSearch = z.infer<typeof filesSearchSchema>

function startOfDay(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date: Date, days: number): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

// The chosen day in the operator's own time zone, as the [from, to) the server filters on.
export function dayRange(
	day: FilesSearch['fileDay'],
	now: Date = new Date(),
): { from: Date; to: Date } | null {
	if (!day) return null
	let start: Date
	if (day === 'today') start = startOfDay(now)
	else if (day === 'yesterday') start = addDays(startOfDay(now), -1)
	else {
		const [year, month, date] = day.split('-').map(Number)
		start = new Date(year as number, (month as number) - 1, date as number)
	}
	// Dates: tRPC sends them as ISO strings, the server coerces them back.
	return { from: start, to: addDays(start, 1) }
}

export function localDayKey(date: Date): string {
	const pad = (value: number) => String(value).padStart(2, '0')
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export interface FilesDay {
	key: string
	date: Date
	documents: MessageFileRow[]
	images: MessageFileRow[]
}

// One block per local day, most recent first, documents as rows above the photos.
export function groupFilesByDay(files: readonly MessageFileRow[]): FilesDay[] {
	const days: FilesDay[] = []
	for (const file of files) {
		const date = new Date(file.sentAt)
		const key = localDayKey(date)
		let day = days.at(-1)
		if (day?.key !== key) {
			day = { key, date, documents: [], images: [] }
			days.push(day)
		}
		if (isImageAttachmentType(file.mimeType)) day.images.push(file)
		else day.documents.push(file)
	}
	return days
}

export type DayLabel = { kind: 'today' | 'yesterday' } | { kind: 'date'; date: Date }

export function dayLabel(date: Date, now: Date = new Date()): DayLabel {
	const key = localDayKey(date)
	if (key === localDayKey(now)) return { kind: 'today' }
	if (key === localDayKey(addDays(now, -1))) return { kind: 'yesterday' }
	return { kind: 'date', date }
}

// Who the file comes from: the author's Moyen, « Coordination, Marie », otherwise the fil.
export type FileLegend =
	| { kind: 'asset'; name: string }
	| { kind: 'coordination'; name: string }
	| { kind: 'thread'; name: string | null }

export function fileLegend(file: MessageFileRow): FileLegend {
	if (file.fromCoordination) return { kind: 'coordination', name: file.authorName ?? '' }
	if (file.authorAssetName) return { kind: 'asset', name: file.authorAssetName }
	return { kind: 'thread', name: file.threadLabel }
}

export function toAttachment(file: MessageFileRow): MessageAttachment {
	return {
		id: file.id,
		mimeType: file.mimeType,
		size: file.size,
		name: file.name,
		width: file.width,
		height: file.height,
		removed: false,
	}
}

// A Message rebuilt from its loaded files for the photo viewer: no position, so no map link.
export function viewerMessages(files: readonly MessageFileRow[]): MessageRow[] {
	const byMessage = new Map<string, MessageRow>()
	for (const file of [...files].reverse()) {
		const message: MessageRow = byMessage.get(file.messageId) ?? {
			id: file.messageId,
			operationId: '',
			targetType: file.targetType,
			targetOrganizationId: file.targetOrganizationId,
			targetTeamId: file.targetTeamId,
			targetAssetId: file.targetAssetId,
			authorId: null,
			authorOrganizationId: '',
			urgent: false,
			replyToMessageId: null,
			text: file.messageText,
			lat: null,
			lon: null,
			capturedAt: null,
			createdAt: file.sentAt,
			writtenAt: null,
			authorName: file.authorName,
			authorImage: null, // not in the files list
			origin: INTERNET_ORIGIN,
			authorAssetId: file.authorAssetId,
			isDescending: file.fromCoordination,
			authorNameRemoved: false, // a swept Operation has no file left
			attachments: [],
			location: null,
			mentions: [],
		}
		message.attachments.push(toAttachment(file))
		byMessage.set(file.messageId, message)
	}
	return [...byMessage.values()]
}
