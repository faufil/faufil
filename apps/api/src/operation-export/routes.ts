import { safeFileName } from '@faufil/domain'
import { writeSystemEvent } from '@faufil/shared'
import { Hono } from 'hono'

import { exportPieces } from './build'
import { type ExportRequest, checkRequest } from './check-request'
import type { exportSlots } from './export-slots'
import { loadExportContext } from './read'
import { serverExportSlots } from './server-export-slots'
import { type ZipPiece, zipStream } from './zip-stream'

// « Exports de masse » — `GET /api/operation-export/:operationId
// ?data=traces,poi&names=1`: the Operation's data as a zip, built while it downloads.
// Admin and Éditeur of the Operation, like `logEntry.exportEntries`. The Journal entry
// is written before the first byte, and the export does not start without it.
//
// `GET …/:operationId/check` answers the same refusals (401, 403, 400, 429) with
// no side effect, or 204. The App Coordination asks it first, then lets the browser
// download the zip itself: a refusal read by the page keeps the user on it, and the zip
// never sits in the page's memory.

export function createOperationExportRoutes(
	options: {
		slots?: ReturnType<typeof exportSlots>
		// Tests swap the files for a source that fails mid-way.
		pieces?: typeof exportPieces
	} = {},
) {
	const slots = options.slots ?? serverExportSlots
	const pieces = options.pieces ?? exportPieces
	const routes = new Hono()

	routes.get('/:operationId/check', async (c) => {
		const checked = await checkRequest(c)
		if ('refusal' in checked) return c.json({ error: checked.refusal }, checked.status)
		if (slots.full()) return c.json({ error: 'TOO_MANY_EXPORTS' }, 429)
		return c.body(null, 204)
	})

	routes.get('/:operationId', async (c) => {
		const checked = await checkRequest(c)
		if ('refusal' in checked) return c.json({ error: checked.refusal }, checked.status)

		const release = slots.acquire()
		if (!release) return c.json({ error: 'TOO_MANY_EXPORTS' }, 429)
		try {
			return await startExport(checked.request, pieces, release)
		} catch (error) {
			release()
			throw error
		}
	})
	return routes
}

// Writes the Journal entry, then hands back the zip as a stream that calls `release`
// once it ends, whatever the outcome.
async function startExport(
	request: ExportRequest,
	pieces: typeof exportPieces,
	release: () => void,
): Promise<Response> {
	const context = await loadExportContext(request.operationId, request.names)
	if (!context) throw new Error('operation vanished')
	await writeSystemEvent({
		operationId: request.operationId,
		actorId: request.user.id,
		code: 'OPERATION_EXPORTED',
		description: `Export de l'opération en zip : ${request.data.join(', ')}, ${context.withNames ? 'avec noms' : 'sans noms'}.`,
		visibility: 'OPERATION',
	})
	const exportedAt = new Date()
	const author = context.withNames ? request.user.name : null
	const iterator: AsyncIterator<ZipPiece> = pieces(context, request.data, { exportedAt, author })
	const fileName = `${safeFileName(context.operation.name)}-${exportedAt.toISOString().slice(0, 10)}.zip`
	return new Response(zipStream(iterator, release), {
		headers: {
			'Content-Type': 'application/zip',
			'Content-Disposition': `attachment; filename="${fileName}"`,
			'Cache-Control': 'no-store',
		},
	})
}

export const operationExport = createOperationExportRoutes()
