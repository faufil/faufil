// "Message attachments" — what a received file becomes on disk. An image goes through
// `sharp` (EXIF and GPS gone, original not kept) into two WebP files; a PDF is kept as received
// once its signature is checked.

import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import {
	MAX_MESSAGE_ATTACHMENT_BYTES,
	MESSAGE_ATTACHMENT_ERROR,
	type MessageAttachmentErrorCode,
	isAcceptedAttachmentType,
	isImageAttachmentType,
	serverConfig,
	sniffAttachmentType,
} from '@faufil/domain'
import sharp from 'sharp'

const FULL_SIZE_PX = 2048
const THUMBNAIL_SIZE_PX = 512
// A decompression bomb stops here rather than in memory: 40 megapixels covers any phone camera.
const MAX_INPUT_PIXELS = 40_000_000
const MAX_NAME_LENGTH = 200

export class AttachmentRefused extends Error {
	constructor(readonly code: MessageAttachmentErrorCode) {
		super(code)
	}
}

// The file as sent in a Message, or its 512 px preview (images only).
export type AttachmentVariant = 'main' | 'thumbnail'

export interface ProcessedAttachment {
	mimeType: 'image/webp' | 'application/pdf'
	main: Buffer
	thumbnail: Buffer | null
	width: number | null
	height: number | null
}

async function processImage(bytes: Buffer): Promise<ProcessedAttachment> {
	// `.rotate()` applies the EXIF orientation before the metadata goes; `.webp()` without
	// `.withMetadata()` writes none, GPS included.
	const image = sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).rotate()
	const fit = { fit: 'inside', withoutEnlargement: true } as const
	try {
		const main = await image
			.clone()
			.resize(FULL_SIZE_PX, FULL_SIZE_PX, fit)
			.webp()
			.toBuffer({ resolveWithObject: true })
		const thumbnail = await image
			.clone()
			.resize(THUMBNAIL_SIZE_PX, THUMBNAIL_SIZE_PX, fit)
			.webp()
			.toBuffer()
		return {
			mimeType: 'image/webp',
			main: main.data,
			thumbnail,
			width: main.info.width,
			height: main.info.height,
		}
	} catch (error) {
		const tooManyPixels = error instanceof Error && /pixel limit/i.test(error.message)
		throw new AttachmentRefused(
			tooManyPixels ? MESSAGE_ATTACHMENT_ERROR.tooLarge : MESSAGE_ATTACHMENT_ERROR.unreadable,
		)
	}
}

// The announced type must be one Faufil takes, and the bytes must really be of that family.
export async function processAttachment(
	announcedType: string,
	bytes: Buffer,
): Promise<ProcessedAttachment> {
	if (!isAcceptedAttachmentType(announcedType)) {
		throw new AttachmentRefused(MESSAGE_ATTACHMENT_ERROR.unsupportedType)
	}
	if (bytes.length > MAX_MESSAGE_ATTACHMENT_BYTES) {
		throw new AttachmentRefused(MESSAGE_ATTACHMENT_ERROR.tooLarge)
	}
	const actualType = sniffAttachmentType(bytes)
	if (!actualType || isImageAttachmentType(actualType) !== isImageAttachmentType(announcedType)) {
		throw new AttachmentRefused(MESSAGE_ATTACHMENT_ERROR.unreadable)
	}
	if (actualType === 'application/pdf') {
		return { mimeType: actualType, main: bytes, thumbnail: null, width: null, height: null }
	}
	return processImage(bytes)
}

// No path separator, no control character, bounded. `null` when nothing is left.
export function cleanAttachmentName(name: string): string | null {
	const cleaned = name
		.replace(/[\p{Cc}/\\]/gu, '')
		.trim()
		.slice(0, MAX_NAME_LENGTH)
	return cleaned.length > 0 ? cleaned : null
}

export function attachmentsDir(uploadsDir = serverConfig().uploadsDir): string {
	return join(resolve(uploadsDir), 'message-attachments')
}

// Ids are UUIDs checked by the route before they reach a path.
function attachmentPath(id: string, variant: AttachmentVariant): string {
	return join(attachmentsDir(), variant === 'main' ? id : `${id}-thumbnail`)
}

// Written under temporary names first: `commit` puts them in place once the row exists,
// `discard` drops them when the row could not be written.
export async function stageAttachmentFiles(id: string, processed: ProcessedAttachment) {
	await mkdir(attachmentsDir(), { recursive: true })
	const suffix = `.${crypto.randomUUID()}.tmp`
	const files = [{ data: processed.main, to: attachmentPath(id, 'main') }]
	if (processed.thumbnail) {
		files.push({ data: processed.thumbnail, to: attachmentPath(id, 'thumbnail') })
	}
	const staged = files.map((file) => ({ ...file, from: file.to + suffix }))
	for (const file of staged) await writeFile(file.from, file.data)
	return {
		size: processed.main.length + (processed.thumbnail?.length ?? 0),
		commit: async () => {
			for (const file of staged) await rename(file.from, file.to)
		},
		discard: async () => {
			for (const file of staged) await rm(file.from, { force: true })
		},
	}
}

export async function readAttachmentFile(
	id: string,
	variant: AttachmentVariant,
): Promise<Buffer | null> {
	try {
		return await readFile(attachmentPath(id, variant))
	} catch {
		return null
	}
}
