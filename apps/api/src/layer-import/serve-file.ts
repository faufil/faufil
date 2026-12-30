import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import type { Context } from 'hono'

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

// A file on the server's disk, whole or by the `Range` the request asks for.
export async function serveFileWithRanges(c: Context, path: string): Promise<Response> {
	let size: number
	try {
		size = (await stat(path)).size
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
		return c.body(Readable.toWeb(createReadStream(path)) as ReadableStream, 200, {
			...headers,
			'Content-Length': String(size),
		})
	}
	const bytes = byteRange(range, size)
	if (!bytes) return c.body(null, 416, { 'Content-Range': `bytes */${size}` })
	const { start, end } = bytes
	return c.body(Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream, 206, {
		...headers,
		'Content-Range': `bytes ${start}-${end}/${size}`,
		'Content-Length': String(end - start + 1),
	})
}
