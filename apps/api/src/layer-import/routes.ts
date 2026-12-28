import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { auth } from '@faufil/db'
import {
	LayerImportError,
	type LayerImportErrorCode,
	layerImportUrlSourceSchema,
} from '@faufil/domain'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'

import { readableLinkFile } from '../layer-access'
import { mayWriteLayers } from '../layer-write-check'
import type { LayerImportService } from './service'
import { MAX_DOWNLOAD_BYTES } from './source'

// -§4 — the HTTP surface of the import service. Plain Hono
// routes rather than tRPC procedures: an upload is binary, and the PMTiles file
// is read by the map with Range requests. The state of each Calque lié is read
// through tRPC (`layerLink.list`).

export const MAX_UPLOAD_BYTES = MAX_DOWNLOAD_BYTES + 1024 * 1024

export const STATUS_BY_CODE: Record<
	LayerImportErrorCode,
	400 | 404 | 409 | 410 | 413 | 422 | 502 | 504
> = {
	unreadable: 422,
	'unknown-projection': 422,
	'invalid-geometries': 422,
	timeout: 504,
	'address-refused': 400,
	'too-large': 413,
	'stage-expired': 410,
	busy: 409,
	'unsupported-format': 422,
	unreachable: 502,
	'unknown-layer': 422,
	'unsupported-output': 422,
	'empty-response': 422,
	'storage-limit': 413,
}

const commitSchema = z
	.object({
		operationId: z.string().uuid(),
		stageId: z.string().uuid(),
		perimeterOnly: z.boolean().default(false),
		layerId: z.string().uuid().optional(),
		name: z.string().trim().min(1).max(200).optional(),
		parentLayerId: z.string().uuid().nullable().optional(),
	})
	.refine((value) => (value.layerId === undefined) !== (value.name === undefined), {
		message: 'layerId-xor-name',
	})

const summarySchema = z.object({
	operationId: z.string().uuid(),
	source: layerImportUrlSourceSchema,
})

const inspectSchema = z.object({
	operationId: z.string().uuid(),
	url: z.string().trim().min(1).max(2000),
})

const refreshSchema = z.object({ operationId: z.string().uuid(), layerId: z.string().uuid() })

function errorResponse(error: unknown) {
	if (error instanceof LayerImportError) {
		return {
			body: { error: error.code, message: error.message, ...error.details },
			status: STATUS_BY_CODE[error.code],
		}
	}
	throw error
}

// An upload is read whole into memory: refuse an anonymous one before reading it (the size
// is capped by `bodyLimit`, which also counts a body sent without a Content-Length).
async function checkUploadAllowed(c: Context): Promise<Response | null> {
	const session = await auth.api.getSession({ headers: c.req.raw.headers })
	if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)
	return null
}

// The caller's id when they may write to the Operation, else the refusal to answer with.
async function writerOf(c: Context, operationId: string): Promise<string | Response> {
	const session = await auth.api.getSession({ headers: c.req.raw.headers })
	if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)
	const writes = await mayWriteLayers(session.user.id, operationId)
	return writes ? session.user.id : c.json({ error: 'FORBIDDEN' }, 403)
}

// The bytes a `Range` header asks for: null when it cannot be satisfied.
function byteRange(header: string, size: number): { start: number; end: number } | null {
	const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
	if (!match || (match[1] === '' && match[2] === '')) return null
	let start: number
	let end: number
	if (match[1] === '') {
		// bytes=-N: the last N bytes.
		start = Math.max(0, size - Number(match[2]))
		end = size - 1
	} else {
		start = Number(match[1])
		end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
	}
	return start >= size || start > end ? null : { start, end }
}

async function summarizeUploaded(c: Context, service: LayerImportService): Promise<Response> {
	const refused = await checkUploadAllowed(c)
	if (refused) return refused
	const form = await c.req.parseBody()
	const operationId = z.string().uuid().safeParse(form.operationId)
	const file = form.file
	if (!operationId.success || !(file instanceof File)) {
		return c.json({ error: 'BAD_REQUEST' }, 400)
	}
	const userId = await writerOf(c, operationId.data)
	if (typeof userId !== 'string') return userId
	const result = await service.summarizeUpload({
		operationId: operationId.data,
		userId,
		fileName: file.name,
		data: new Uint8Array(await file.arrayBuffer()),
	})
	return c.json(result)
}

async function summarizeAddress(c: Context, service: LayerImportService): Promise<Response> {
	const parsed = summarySchema.safeParse(await c.req.json().catch(() => null))
	if (!parsed.success) return c.json({ error: 'BAD_REQUEST' }, 400)
	const userId = await writerOf(c, parsed.data.operationId)
	if (typeof userId !== 'string') return userId
	return c.json(
		await service.summarizeUrl({
			operationId: parsed.data.operationId,
			userId,
			source: parsed.data.source,
		}),
	)
}

interface RefreshRequest {
	operationId: string
	layerId: string
	upload?: { fileName: string; data: Uint8Array }
}

// The body of a refresh: JSON from an address, or multipart with the file dropped again.
async function readRefreshRequest(c: Context): Promise<RefreshRequest | Response> {
	if (!(c.req.header('content-type') ?? '').startsWith('multipart/form-data')) {
		const parsed = refreshSchema.safeParse(await c.req.json().catch(() => null))
		return parsed.success ? parsed.data : c.json({ error: 'BAD_REQUEST' }, 400)
	}
	const refused = await checkUploadAllowed(c)
	if (refused) return refused
	const form = await c.req.parseBody()
	const parsed = refreshSchema.safeParse({ operationId: form.operationId, layerId: form.layerId })
	if (!parsed.success) return c.json({ error: 'BAD_REQUEST' }, 400)
	if (!(form.file instanceof File)) return parsed.data
	return {
		...parsed.data,
		upload: { fileName: form.file.name, data: new Uint8Array(await form.file.arrayBuffer()) },
	}
}

export function createLayerImportRoutes(service: LayerImportService) {
	const routes = new Hono()
	const capUpload = bodyLimit({
		maxSize: MAX_UPLOAD_BYTES,
		onError: (c) => c.json({ error: 'too-large' }, 413),
	})
	routes.use('/summary', capUpload)
	routes.use('/refresh', capUpload)

	// Reads a source (a file dropped as multipart, or an address as JSON) and
	// answers with its summary and a `stageId` to commit.
	routes.post('/summary', async (c) => {
		const isUpload = (c.req.header('content-type') ?? '').startsWith('multipart/form-data')
		try {
			return isUpload ? await summarizeUploaded(c, service) : await summarizeAddress(c, service)
		} catch (error) {
			const { body, status } = errorResponse(error)
			return c.json(body, status)
		}
	})

	// What an address says about itself: its format, and for a WFS its layers.
	routes.post('/inspect', async (c) => {
		const parsed = inspectSchema.safeParse(await c.req.json().catch(() => null))
		if (!parsed.success) return c.json({ error: 'BAD_REQUEST' }, 400)
		const writer = await writerOf(c, parsed.data.operationId)
		if (typeof writer !== 'string') return writer
		try {
			return c.json(await service.inspect(parsed.data.url))
		} catch (error) {
			const { body, status } = errorResponse(error)
			return c.json(body, status)
		}
	})

	// Turns a summarised source into Objets (answers 200 with the count) or into a
	// Calque lié (answers 202: the conversion goes on, read `layerLink.list`).
	routes.post('/commit', async (c) => {
		const parsed = commitSchema.safeParse(await c.req.json().catch(() => null))
		if (!parsed.success) return c.json({ error: 'BAD_REQUEST' }, 400)
		const userId = await writerOf(c, parsed.data.operationId)
		if (typeof userId !== 'string') return userId
		try {
			const { layerId, name, parentLayerId } = parsed.data
			const result = await service.commit({
				stageId: parsed.data.stageId,
				operationId: parsed.data.operationId,
				userId,
				perimeterOnly: parsed.data.perimeterOnly,
				target: layerId ? { layerId } : { name: name ?? '', parentLayerId },
			})
			return c.json(result, result.kind === 'linked' ? 202 : 200)
		} catch (error) {
			const { body, status } = errorResponse(error)
			return c.json(body, status)
		}
	})

	// Runs the conversion of a Calque lié again: from its address (JSON body), or
	// from a file dropped again (multipart, for a link that came from a file).
	routes.post('/refresh', async (c) => {
		const request = await readRefreshRequest(c)
		if (request instanceof Response) return request
		const { operationId, layerId, upload } = request
		const userId = await writerOf(c, operationId)
		if (typeof userId !== 'string') return userId
		try {
			const result = await service.refresh({ layerId, operationId, userId, upload })
			return c.json(result, 202)
		} catch (error) {
			const { body, status } = errorResponse(error)
			return c.json(body, status)
		}
	})

	// The PMTiles file of a Calque lié, with HTTP Range, same read rights as the tree.
	routes.get('/files/:layerId', async (c) => {
		const file = await readableLinkFile(c, service)
		if (file instanceof Response) return file

		let size: number
		try {
			size = (await stat(file.path)).size
		} catch {
			return c.json({ error: 'not found' }, 404)
		}
		const headers = {
			'Content-Type': 'application/octet-stream',
			'Accept-Ranges': 'bytes',
			'Cache-Control': 'private, no-cache',
		}
		const range = c.req.header('range')
		if (!range) {
			return c.body(Readable.toWeb(createReadStream(file.path)) as ReadableStream, 200, {
				...headers,
				'Content-Length': String(size),
			})
		}
		const bytes = byteRange(range, size)
		if (!bytes) return c.body(null, 416, { 'Content-Range': `bytes */${size}` })
		const { start, end } = bytes
		return c.body(
			Readable.toWeb(createReadStream(file.path, { start, end })) as ReadableStream,
			206,
			{
				...headers,
				'Content-Range': `bytes ${start}-${end}/${size}`,
				'Content-Length': String(end - start + 1),
			},
		)
	})

	return routes
}
