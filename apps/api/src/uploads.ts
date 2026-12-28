// Local disk file storage for uploaded images (avatars, Organization logos):
// no cloud object store. A plain Hono route rather than a tRPC procedure, same rationale
// as auth.handler: tRPC has no good binary story, and this isn't an auth concern.
// What one account may send here is bounded in upload-limits.ts.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { auth } from '@faufil/db'
import { serverConfig } from '@faufil/domain'
import { Hono } from 'hono'
import {
	MAX_UPLOAD_BYTES,
	refuseOverUploadRate,
	toStoredImage,
	uploadBodyLimit,
} from './upload-limits'

const UPLOADS_DIR = resolve(serverConfig().uploadsDir)
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])
// Server-generated filenames only (crypto.randomUUID() + .webp) — this pattern
// is a defense-in-depth check, not the primary defense against path traversal
// (we never derive a filename from user input in the first place).
const FILENAME_PATTERN = /^[0-9a-f-]+\.webp$/

export const uploads = new Hono()

uploads.post('/', uploadBodyLimit, async (c) => {
	const session = await auth.api.getSession({ headers: c.req.raw.headers })
	if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)
	const rateLimited = refuseOverUploadRate(c, session.user.id)
	if (rateLimited) return rateLimited

	const body = await c.req.parseBody()
	const file = body.file
	if (!(file instanceof File)) return c.json({ error: 'FILE_REQUIRED' }, 400)
	if (!ALLOWED_MIME_TYPES.has(file.type)) return c.json({ error: 'UNSUPPORTED_FILE_TYPE' }, 400)
	if (file.size > MAX_UPLOAD_BYTES) return c.json({ error: 'FILE_TOO_LARGE' }, 413)

	const stored = await toStoredImage(Buffer.from(await file.arrayBuffer()))
	if (!stored.ok) return c.json({ error: stored.error }, stored.status)

	const filename = `${crypto.randomUUID()}.webp`
	await mkdir(UPLOADS_DIR, { recursive: true })
	await writeFile(join(UPLOADS_DIR, filename), stored.data)

	const baseURL = serverConfig().apiBaseUrl
	return c.json({ url: `${baseURL}/api/uploads/files/${filename}` })
})

uploads.get('/files/:filename', async (c) => {
	const session = await auth.api.getSession({ headers: c.req.raw.headers })
	if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)

	const filename = c.req.param('filename')
	if (!FILENAME_PATTERN.test(filename)) return c.json({ error: 'not found' }, 404)

	try {
		const data = await readFile(join(UPLOADS_DIR, filename))
		// A new upload gets a new name, so a file never changes under its address.
		const cache = 'private, max-age=31536000, immutable'
		return c.body(data, 200, { 'Content-Type': 'image/webp', 'Cache-Control': cache })
	} catch {
		return c.json({ error: 'not found' }, 404)
	}
})
