// Message attachments. Upload first (`POST /`, an id chosen by
// the client so a retry stores nothing twice), then `message.send` joins the ids. A plain Hono
// route like uploads.ts: tRPC has no binary story.

import { auth } from '@faufil/db'
import {
	MAX_MESSAGE_ATTACHMENT_BYTES,
	MESSAGE_ATTACHMENT_ERROR,
	messageTargetTypeSchema,
} from '@faufil/domain'
import {
	type MessageAttachmentRow,
	authorizeAttachmentUpload,
	canOpenMessageAttachment,
	findMessageAttachment,
	insertMessageAttachment,
	toMessageAttachment,
} from '@faufil/shared'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'

import {
	AttachmentRefused,
	type AttachmentVariant,
	cleanAttachmentName,
	processAttachment,
	readAttachmentFile,
	stageAttachmentFiles,
} from './message-attachment-files'
import { reserveStorageOr413 } from './storage-refusal'

// Room for the multipart envelope and the text fields around the file itself.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024

const uploadFieldsSchema = z
	.object({
		id: z.string().uuid(),
		operationId: z.string().uuid(),
		targetType: messageTargetTypeSchema,
		targetOrganizationId: z.string().uuid().optional(),
		targetTeamId: z.string().uuid().optional(),
		targetAssetId: z.string().uuid().optional(),
	})
	.refine(
		(fields) =>
			(fields.targetType !== 'organization' || !!fields.targetOrganizationId) &&
			(fields.targetType !== 'team' || !!fields.targetTeamId) &&
			(fields.targetType !== 'asset' || !!fields.targetAssetId),
	)

const idSchema = z.string().uuid()

async function sessionUserId(c: Context): Promise<string | null> {
	const session = await auth.api.getSession({ headers: c.req.raw.headers })
	return session?.user.id ?? null
}

function textField(value: unknown): string | undefined {
	return typeof value === 'string' && value.length > 0 ? value : undefined
}

type UploadFields = z.infer<typeof uploadFieldsSchema>

// Same id sent again by its uploader for the same fil: the stored file, nothing rewritten.
// By anyone else, or for another fil: refused.
function replayResponse(
	c: Context,
	existing: MessageAttachmentRow,
	userId: string,
	fields: UploadFields,
) {
	const sameUpload =
		existing.uploaderId === userId &&
		existing.operationId === fields.operationId &&
		existing.targetType === fields.targetType &&
		existing.targetOrganizationId === (fields.targetOrganizationId ?? null) &&
		existing.targetTeamId === (fields.targetTeamId ?? null) &&
		existing.targetAssetId === (fields.targetAssetId ?? null)
	if (!sameUpload) return c.json({ error: MESSAGE_ATTACHMENT_ERROR.idTaken }, 409)
	return c.json(toMessageAttachment(existing), 200)
}

export const messageAttachments = new Hono()

messageAttachments.post(
	'/',
	bodyLimit({
		maxSize: MAX_MESSAGE_ATTACHMENT_BYTES + MULTIPART_OVERHEAD_BYTES,
		onError: (c) => c.json({ error: MESSAGE_ATTACHMENT_ERROR.tooLarge }, 413),
	}),
	async (c) => {
		const userId = await sessionUserId(c)
		if (!userId) return c.json({ error: 'UNAUTHORIZED' }, 401)

		const body = await c.req.parseBody()
		const fields = uploadFieldsSchema.safeParse({
			id: body.id,
			operationId: body.operationId,
			targetType: body.targetType,
			targetOrganizationId: textField(body.targetOrganizationId),
			targetTeamId: textField(body.targetTeamId),
			targetAssetId: textField(body.targetAssetId),
		})
		const file = body.file
		if (!fields.success || !(file instanceof File)) return c.json({ error: 'BAD_REQUEST' }, 400)
		const { id, ...targetInput } = fields.data

		const existing = await findMessageAttachment(id)
		if (existing) return replayResponse(c, existing, userId, fields.data)

		const target = await authorizeAttachmentUpload(userId, targetInput)
		if (!target) return c.json({ error: 'FORBIDDEN' }, 403)

		let processed: Awaited<ReturnType<typeof processAttachment>>
		try {
			processed = await processAttachment(file.type, Buffer.from(await file.arrayBuffer()))
		} catch (error) {
			if (error instanceof AttachmentRefused) return c.json({ error: error.code }, 400)
			throw error
		}

		const staged = await stageAttachmentFiles(id, processed)
		const row: MessageAttachmentRow = {
			id,
			operationId: targetInput.operationId,
			messageId: null,
			uploaderId: userId,
			targetType: target.targetType,
			targetOrganizationId: target.targetOrganizationId,
			targetTeamId: target.targetTeamId,
			targetAssetId: target.targetAssetId,
			mimeType: processed.mimeType,
			size: staged.size,
			name: cleanAttachmentName(file.name),
			width: processed.width,
			height: processed.height,
			createdAt: new Date(),
			removedAt: null,
		}
		const code = MESSAGE_ATTACHMENT_ERROR.storageLimit
		const reserved = await reserveStorageOr413(
			c,
			{ operationId: row.operationId, bytes: row.size, code, discard: staged.discard },
			(tx) => insertMessageAttachment(row, tx),
		)
		if (!reserved.ok) return reserved.response
		if (!reserved.value) {
			// Taken between the lookup and the insert: a concurrent retry, or someone else.
			await staged.discard()
			const winner = await findMessageAttachment(id)
			if (!winner) throw new Error('message attachment vanished after an id conflict')
			return replayResponse(c, winner, userId, fields.data)
		}
		await staged.commit()
		return c.json(toMessageAttachment(row), 201)
	},
)

// `attachment` for a PDF: never rendered inside the app's origin. The ASCII
// fallback keeps old clients happy, `filename*` carries the real name.
function contentDisposition(row: MessageAttachmentRow): string {
	const kind = row.mimeType === 'application/pdf' ? 'attachment' : 'inline'
	if (!row.name) return kind
	const ascii = row.name.replace(/[^\x20-\x7e]|["\\]/g, '_')
	return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(row.name)}`
}

async function serve(c: Context, variant: AttachmentVariant) {
	const userId = await sessionUserId(c)
	if (!userId) return c.json({ error: 'UNAUTHORIZED' }, 401)

	// One answer for "does not exist", "not yours to read" and "removed": the exact URL tells
	// nothing to someone outside the audience.
	const notFound = c.json({ error: 'NOT_FOUND' }, 404)
	const id = idSchema.safeParse(c.req.param('id'))
	if (!id.success) return notFound
	const row = await findMessageAttachment(id.data)
	if (!row || !(await canOpenMessageAttachment(userId, row))) return notFound

	const data = await readAttachmentFile(row.id, variant)
	if (!data) return notFound
	return c.body(new Uint8Array(data), 200, {
		'Content-Type': row.mimeType,
		'Content-Disposition': contentDisposition(row),
		'X-Content-Type-Options': 'nosniff',
		// A removal must close the file at once: nothing kept by a shared cache.
		'Cache-Control': 'private, no-store',
	})
}

messageAttachments.get('/:id', (c) => serve(c, 'main'))
messageAttachments.get('/:id/thumbnail', (c) => serve(c, 'thumbnail'))
