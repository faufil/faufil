import { z } from 'zod'

// "Message attachments" — images and PDF joined to a Message.

export const MAX_MESSAGE_ATTACHMENTS = 10
export const MAX_MESSAGE_ATTACHMENT_BYTES = 10 * 1024 * 1024

// What a client may announce. Images are stored as WebP after processing, a PDF as received.
export const MESSAGE_ATTACHMENT_ACCEPTED_TYPES = [
	'image/png',
	'image/jpeg',
	'image/webp',
	'application/pdf',
] as const
export type MessageAttachmentAcceptedType = (typeof MESSAGE_ATTACHMENT_ACCEPTED_TYPES)[number]

// One stable code per refusal, read by both apps to say why.
export const MESSAGE_ATTACHMENT_ERROR = {
	unsupportedType: 'UNSUPPORTED_FILE_TYPE',
	tooLarge: 'FILE_TOO_LARGE',
	unreadable: 'UNREADABLE_FILE',
	tooMany: 'TOO_MANY_ATTACHMENTS',
	idTaken: 'ATTACHMENT_ID_TAKEN',
	invalid: 'INVALID_ATTACHMENT',
	// The trial's storage would go past its limit.
	storageLimit: 'STORAGE_LIMIT_REACHED',
} as const
export type MessageAttachmentErrorCode =
	(typeof MESSAGE_ATTACHMENT_ERROR)[keyof typeof MESSAGE_ATTACHMENT_ERROR]

// Uploaded first through `POST /api/message-attachments`, joined by `message.send`.
export const messageAttachmentIdsSchema = z
	.array(z.string().uuid())
	.max(MAX_MESSAGE_ATTACHMENTS, MESSAGE_ATTACHMENT_ERROR.tooMany)
	.optional()

export function isAcceptedAttachmentType(type: string): type is MessageAttachmentAcceptedType {
	return (MESSAGE_ATTACHMENT_ACCEPTED_TYPES as readonly string[]).includes(type)
}

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
	return signature.every((byte, index) => bytes[offset + index] === byte)
}

// The type the bytes actually are, whatever the client announced. `null` for anything else.
export function sniffAttachmentType(bytes: Uint8Array): MessageAttachmentAcceptedType | null {
	if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
	if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg'
	// RIFF....WEBP
	if (
		startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
		startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
	) {
		return 'image/webp'
	}
	if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf' // %PDF-
	return null
}

export function isImageAttachmentType(type: string): boolean {
	return type.startsWith('image/')
}

// What every reader of the Message gets. `name` is null for the public-link visitor
// and once removed; `width`/`height` are null for a PDF.
export const messageAttachmentSchema = z.object({
	id: z.string().uuid(),
	mimeType: z.string(),
	size: z.number().int(),
	name: z.string().nullable(),
	width: z.number().int().nullable(),
	height: z.number().int().nullable(),
	removed: z.boolean(),
})
export type MessageAttachment = z.infer<typeof messageAttachmentSchema>

// The Journal counts images and documents, never a file name: the Journal is
// immutable and a name would survive the removal.
export function describeAttachments(attachments: ReadonlyArray<{ mimeType: string }>): string {
	const images = attachments.filter((attachment) => isImageAttachmentType(attachment.mimeType))
	const documents = attachments.length - images.length
	const parts: string[] = []
	if (images.length > 0) parts.push(`${images.length} image${images.length > 1 ? 's' : ''}`)
	if (documents > 0) parts.push(`${documents} document${documents > 1 ? 's' : ''}`)
	return parts.join(', ')
}

// The Message as the Journal writes it: its text, then the count of its files.
export function messageJournalText(
	text: string,
	attachments: ReadonlyArray<{ mimeType: string }>,
): string {
	const files = describeAttachments(attachments)
	if (!files) return text
	return text ? `${text} (${files})` : files
}
