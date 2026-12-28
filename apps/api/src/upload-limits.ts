// Bounds what one account can make the server do through POST /api/uploads: the body is
// capped before it is read (`uploadBodyLimit`), sharp refuses a decompression bomb
// (`limitInputPixels`), and two limiters per account cap the number of uploads. The per-day one
// is also the disk quota: a stored file is at most 512 px of webp, and
// profile-image-cleanup.ts deletes the ones nothing names once they are 24 hours old (hourly
// pass), so an account's unused files on disk never exceed about two days of uploads:
// 2 × UPLOADS_PER_DAY files of a few dozen KB.

import { sniffAttachmentType } from '@faufil/domain'
import { createRateLimiter } from '@faufil/shared'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import sharp from 'sharp'

// Generous cap on the *original* upload: phone camera photos routinely run 8-15MB. sharp
// resizes/re-encodes to webp regardless, so this only bounds how much raw data we accept
// before doing that, not the stored size.
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
// Room for the multipart envelope around the file itself.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024
// A decompression bomb stops here rather than in memory: 40 megapixels covers any phone camera,
// the same bound as message-attachment-files.ts.
export const MAX_UPLOAD_INPUT_PIXELS = 40_000_000

// Choosing a photo, cropping it wrong and choosing again stays well inside both.
export const uploadBurstRateLimited = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 20 })
export const UPLOADS_PER_DAY = 100
export const uploadDailyRateLimited = createRateLimiter({
	windowMs: 24 * 60 * 60 * 1000,
	max: UPLOADS_PER_DAY,
})

export const uploadBodyLimit = bodyLimit({
	maxSize: MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES,
	onError: (c) => c.json({ error: 'FILE_TOO_LARGE' }, 413),
})

/** Counts one upload for `userId`; returns the 429 response when either limiter refuses it. */
export function refuseOverUploadRate(c: Context, userId: string): Response | null {
	// The wait comes from the limiter that refused: `retryAfterMs` reports a window's remaining
	// time even under its cap, so the daily window must not stretch a ten-minute refusal.
	const refusedBy = !uploadBurstRateLimited(userId)
		? uploadBurstRateLimited
		: !uploadDailyRateLimited(userId)
			? uploadDailyRateLimited
			: null
	if (!refusedBy) return null
	const retryAfterMs = refusedBy.retryAfterMs(userId)
	c.header('Retry-After', String(Math.ceil(retryAfterMs / 1000)))
	return c.json({ error: 'RATE_LIMITED' }, 429)
}

export type StoredImage =
	| { ok: true; data: Buffer }
	| { ok: false; error: 'IMAGE_TOO_LARGE'; status: 413 }
	| { ok: false; error: 'UNSUPPORTED_FILE_TYPE'; status: 400 }

const UNSUPPORTED = { ok: false, error: 'UNSUPPORTED_FILE_TYPE', status: 400 } as const

/** Re-encodes an upload to the stored form: at most 512 px of webp, without metadata. */
export async function toStoredImage(buffer: Buffer): Promise<StoredImage> {
	// The first bytes decide, not the announced type. sharp would also read an SVG.
	const actualType = sniffAttachmentType(buffer)
	if (!actualType?.startsWith('image/')) return UNSUPPORTED
	try {
		// `.rotate()` applies the EXIF orientation first: an Android photo keeps it.
		// `.webp()` without `.withMetadata()` then strips EXIF, GPS tags included: the point.
		const data = await sharp(buffer, { limitInputPixels: MAX_UPLOAD_INPUT_PIXELS })
			.rotate()
			.resize(512, 512, { fit: 'inside', withoutEnlargement: true })
			.webp()
			.toBuffer()
		return { ok: true, data }
	} catch (error) {
		if (error instanceof Error && /pixel limit/i.test(error.message)) {
			return { ok: false, error: 'IMAGE_TOO_LARGE', status: 413 }
		}
		// Not an image sharp can read, whatever its declared type.
		return UNSUPPORTED
	}
}
