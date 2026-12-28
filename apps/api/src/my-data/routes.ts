import { auth } from '@faufil/db'
import { Hono } from 'hono'

import type { exportSlots } from '../operation-export/export-slots'
import { serverExportSlots } from '../operation-export/server-export-slots'
import { type ZipPiece, zipStream } from '../operation-export/zip-stream'
import { myDataPieces } from './build'

// `GET /api/my-data`: the signed-in person's own data as a zip (RGPD art. 15,
// right of access), built while it downloads, nothing kept on the server. The person is
// the session's, never a parameter: whatever the address carries is ignored. One export
// at a time per person, within the server's limit shared with the Operation export.
//
// `GET /api/my-data/check` answers the same refusals (401, 429) with no side effect, or
// 204: the App Coordination asks it first, then lets the browser download the zip.

export function createMyDataRoutes(
	options: {
		slots?: ReturnType<typeof exportSlots>
		// Tests swap the files for a source that fails mid-way or never ends.
		pieces?: typeof myDataPieces
	} = {},
) {
	const slots = options.slots ?? serverExportSlots
	const pieces = options.pieces ?? myDataPieces
	const running = new Set<string>()
	const routes = new Hono()

	routes.get('/check', async (c) => {
		const session = await auth.api.getSession({ headers: c.req.raw.headers })
		if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)
		if (running.has(session.user.id) || slots.full()) {
			return c.json({ error: 'TOO_MANY_EXPORTS' }, 429)
		}
		return c.body(null, 204)
	})

	routes.get('/', async (c) => {
		const session = await auth.api.getSession({ headers: c.req.raw.headers })
		if (!session) return c.json({ error: 'UNAUTHORIZED' }, 401)
		const userId = session.user.id
		if (running.has(userId)) return c.json({ error: 'TOO_MANY_EXPORTS' }, 429)
		const releaseSlot = slots.acquire()
		if (!releaseSlot) return c.json({ error: 'TOO_MANY_EXPORTS' }, 429)
		running.add(userId)
		const release = () => {
			running.delete(userId)
			releaseSlot()
		}
		const exportedAt = new Date()
		const iterator: AsyncIterator<ZipPiece> = pieces(userId, exportedAt)
		return new Response(zipStream(iterator, release), {
			headers: {
				'Content-Type': 'application/zip',
				'Content-Disposition': `attachment; filename="mes-donnees-faufil-${exportedAt.toISOString().slice(0, 10)}.zip"`,
				'Cache-Control': 'no-store',
			},
		})
	})
	return routes
}

export const myData = createMyDataRoutes()
