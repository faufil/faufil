// The HTTP surface of the Images calées. Plain Hono routes
// (tRPC has no binary story). « Valider le calage » sends the file
// with its corners in one request, so a placement abandoned halfway leaves
// nothing on the server. « Re-caler » is `layer.placeImage` (tRPC).

import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { auth, db, eq, layers, mapLayers } from '@faufil/db'
import {
	type CreateLayerImageFields,
	type LayerImageErrorCode,
	MAX_LAYER_IMAGE_BYTES,
	createLayerImageFieldsSchema,
	generateId,
	nextPosition,
} from '@faufil/domain'
import { emitLayerChanged, isLayerItemHiddenFromUser, logSystemEvent } from '@faufil/shared'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'

import { memberRole as operationRoleOf } from './layer-access'
import { layerImagesDir, processLayerImage, storeLayerImage } from './layer-image-files'
import { reserveStorageOr413 } from './storage-refusal'

export { startLayerImageCleanup } from './layer-image-files'

const STATUS_BY_CODE: Record<LayerImageErrorCode, 413 | 422> = {
	'not-an-image': 422,
	'too-large': 413,
	'too-many-pixels': 422,
	'storage-limit': 413,
}

const MIME_BY_EXTENSION: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg' }

function parseJson(value: unknown): unknown {
	if (typeof value !== 'string') return undefined
	try {
		return JSON.parse(value)
	} catch {
		return undefined
	}
}

function fieldsOf(form: Record<string, unknown>) {
	return createLayerImageFieldsSchema.safeParse({
		operationId: form.operationId,
		name: form.name,
		parentLayerId: form.parentLayerId ? form.parentLayerId : null,
		corners: parseJson(form.corners),
		opacity: Number(form.opacity),
	})
}

async function parentIsInOperation(fields: CreateLayerImageFields): Promise<boolean> {
	if (!fields.parentLayerId) return true
	const [parent] = await db
		.select({ operationId: layers.operationId })
		.from(layers)
		.where(eq(layers.id, fields.parentLayerId))
	return parent?.operationId === fields.operationId
}

async function insertImageSource(input: {
	id: string
	fields: CreateLayerImageFields
	fileName: string
	fileRef: string
	sizeBytes: number
	// Inside the storage reservation's transaction, so the image counts as soon as its row exists.
	tx: Pick<typeof db, 'select' | 'insert'>
}) {
	const { id, fields, tx } = input
	const siblings = (
		await tx
			.select({ position: mapLayers.position, layerId: mapLayers.layerId })
			.from(mapLayers)
			.where(eq(mapLayers.operationId, fields.operationId))
	).filter((row) => row.layerId === fields.parentLayerId)
	await tx.insert(mapLayers).values({
		id,
		operationId: fields.operationId,
		layerId: fields.parentLayerId,
		kind: 'image',
		name: fields.name,
		// The file's own name, shown in the tree beside the Source's name.
		sourceLabel: input.fileName.slice(0, 200),
		urlTemplate: '',
		attribution: '',
		defaultOpacity: fields.opacity,
		imageFileRef: input.fileRef,
		imageCorners: fields.corners,
		imageSizeBytes: input.sizeBytes,
		position: nextPosition(siblings.map((row) => row.position)),
	})
}

async function createImage(c: Context, dir: string): Promise<Response> {
	// The body is read whole into memory: refuse an anonymous one before reading it.
	if (!(await auth.api.getSession({ headers: c.req.raw.headers }))) {
		return c.json({ error: 'UNAUTHORIZED' }, 401)
	}
	const form = await c.req.parseBody()
	const parsed = fieldsOf(form)
	const file = form.file
	if (!parsed.success || !(file instanceof File)) return c.json({ error: 'BAD_REQUEST' }, 400)
	const fields = parsed.data

	const { session, role } = await operationRoleOf(c.req.raw.headers, fields.operationId)
	if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)
	if (role !== 'ADMIN' && role !== 'EDITOR') return c.json({ error: 'FORBIDDEN' }, 403)
	if (!(await parentIsInOperation(fields))) return c.json({ error: 'BAD_REQUEST' }, 400)
	if (file.size > MAX_LAYER_IMAGE_BYTES) return c.json({ error: 'too-large' }, 413)

	const image = await processLayerImage(new Uint8Array(await file.arrayBuffer()))
	if (typeof image === 'string') return c.json({ error: image }, STATUS_BY_CODE[image])

	const id = generateId()
	const fileRef = await storeLayerImage(dir, id, image)
	const discard = () => rm(join(dir, fileRef), { force: true })
	const sizeBytes = image.data.byteLength
	const code = 'storage-limit'
	try {
		const reserved = await reserveStorageOr413(
			c,
			{ operationId: fields.operationId, bytes: sizeBytes, code, discard },
			(tx) => insertImageSource({ id, fields, fileName: file.name, fileRef, sizeBytes, tx }),
		)
		if (!reserved.ok) return reserved.response
	} catch (error) {
		await discard()
		throw error
	}
	await logSystemEvent({
		operationId: fields.operationId,
		actorId: session.user.id,
		code: 'LAYER_IMPORTED',
		description: `Image calée « ${fields.name} » importée (${file.name}).`,
		visibility: 'OPERATION',
		targetType: 'mapLayer',
		targetId: id,
	})
	emitLayerChanged(fields.operationId)
	return c.json({ id, width: image.width, height: image.height }, 201)
}

// The file of an Image calée, with the read rights of the tree: any member of
// the Operation, the public link's service account included.
async function serveImage(c: Context, dir: string): Promise<Response> {
	const sourceId = z.string().uuid().safeParse(c.req.param('sourceId'))
	if (!sourceId.success) return c.json({ error: 'not found' }, 404)
	const [source] = await db.select().from(mapLayers).where(eq(mapLayers.id, sourceId.data))
	if (!source || source.kind !== 'image' || !source.imageFileRef) {
		return c.json({ error: 'not found' }, 404)
	}
	const { session, role } = await operationRoleOf(c.req.raw.headers, source.operationId)
	if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)
	if (!role) return c.json({ error: 'not found' }, 404)
	// The public link never receives an image hidden by default.
	if (
		await isLayerItemHiddenFromUser(session.user.id, source.operationId, { sourceId: source.id })
	) {
		return c.json({ error: 'not found' }, 404)
	}

	const extension = source.imageFileRef.split('.').pop() ?? ''
	const mime = MIME_BY_EXTENSION[extension]
	if (!mime) return c.json({ error: 'not found' }, 404)
	try {
		const data = await readFile(join(dir, source.imageFileRef))
		return c.body(data, 200, {
			'Content-Type': mime,
			'X-Content-Type-Options': 'nosniff',
			// A file is never rewritten: re-placing only moves the corners.
			'Cache-Control': 'private, max-age=86400',
		})
	} catch {
		return c.json({ error: 'not found' }, 404)
	}
}

export function createLayerImageRoutes(dir = layerImagesDir()) {
	const routes = new Hono()
	routes.use(
		'/',
		bodyLimit({
			// The file plus its few form fields.
			maxSize: MAX_LAYER_IMAGE_BYTES + 64 * 1024,
			onError: (c) => c.json({ error: 'too-large' }, 413),
		}),
	)
	routes.post('/', (c) => createImage(c, dir))
	routes.get('/files/:sourceId', (c) => serveImage(c, dir))
	return routes
}

export const layerImages = createLayerImageRoutes()
