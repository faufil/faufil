import { pool } from '@faufil/db'
import sharp from 'sharp'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

import { app } from './index'
import { UPLOADS_PER_DAY, uploadBurstRateLimited, uploadDailyRateLimited } from './upload-limits'
import { pngFile, postUpload, signUpAndGetCookie } from './uploads-test-helpers'

afterEach(() => {
	uploadBurstRateLimited.reset()
	uploadDailyRateLimited.reset()
})

describe('POST /api/uploads limits', () => {
	it('refuses a body over the cap with 413 before reading all of it', async () => {
		const cookie = await signUpAndGetCookie()
		const chunk = new Uint8Array(1024 * 1024)
		const totalChunks = 40
		let pulled = 0
		const body = new ReadableStream<Uint8Array>({
			pull(controller) {
				if (pulled >= totalChunks) return controller.close()
				pulled++
				controller.enqueue(chunk)
			},
		})

		// No Content-Length: the limit has to count the bytes as they come.
		const res = await app.request('/api/uploads', {
			method: 'POST',
			headers: { Cookie: cookie, 'Content-Type': 'multipart/form-data; boundary=x' },
			body,
			// undici needs it for a stream body.
			duplex: 'half',
		})

		expect(res.status).toBe(413)
		expect(await res.json()).toEqual({ error: 'FILE_TOO_LARGE' })
		expect(pulled).toBeLessThan(totalChunks)
	})

	it('refuses a declared Content-Length over the cap with 413', async () => {
		const cookie = await signUpAndGetCookie()

		const res = await app.request('/api/uploads', {
			method: 'POST',
			headers: {
				Cookie: cookie,
				'Content-Type': 'multipart/form-data; boundary=x',
				'Content-Length': String(30 * 1024 * 1024),
			},
			body: 'x',
		})

		expect(res.status).toBe(413)
	})

	it('refuses an image with too many pixels (413), even when the file is small', async () => {
		const cookie = await signUpAndGetCookie()
		// 8000 x 6000 = 48 megapixels of one colour: a few hundred KB as PNG.
		const png = await sharp({
			create: { width: 8000, height: 6000, channels: 3, background: { r: 0, g: 0, b: 0 } },
		})
			.png({ compressionLevel: 9 })
			.toBuffer()
		expect(png.length).toBeLessThan(2 * 1024 * 1024)

		const res = await postUpload(cookie, new File([png], 'bomb.png', { type: 'image/png' }))

		expect(res.status).toBe(413)
		expect(await res.json()).toEqual({ error: 'IMAGE_TOO_LARGE' })
	})

	it('refuses a file that is not a readable image (400), whatever its declared type', async () => {
		const cookie = await signUpAndGetCookie()

		const res = await postUpload(cookie, pngFile(100))

		expect(res.status).toBe(400)
		expect(await res.json()).toEqual({ error: 'UNSUPPORTED_FILE_TYPE' })
	})

	it('limits how many uploads one account makes (429), without touching another account', async () => {
		const cookie = await signUpAndGetCookie()
		const other = await signUpAndGetCookie()

		const statuses: number[] = []
		for (let i = 0; i < 21; i++) statuses.push((await postUpload(cookie)).status)

		expect(statuses.slice(0, 20).every((status) => status === 400)).toBe(true)
		expect(statuses[20]).toBe(429)
		const refused = await postUpload(cookie)
		expect(await refused.json()).toEqual({ error: 'RATE_LIMITED' })
		const retryAfter = Number(refused.headers.get('retry-after'))
		expect(retryAfter).toBeGreaterThan(0)
		// Only the ten-minute limiter refused: the day's window must not leak into the wait.
		expect(retryAfter).toBeLessThanOrEqual(600)
		expect((await postUpload(other)).status).toBe(400)
	})

	it('caps an account at UPLOADS_PER_DAY uploads a day, which bounds its unused files on disk', async () => {
		const cookie = await signUpAndGetCookie()

		let accepted = 0
		for (let i = 0; i < UPLOADS_PER_DAY + 1; i++) {
			// Ten-minute windows pass; the day does not.
			uploadBurstRateLimited.reset()
			if ((await postUpload(cookie)).status !== 429) accepted++
		}

		expect(accepted).toBe(UPLOADS_PER_DAY)
		// Refused by the day, so the wait is the day's, not ten minutes.
		uploadBurstRateLimited.reset()
		const refused = await postUpload(cookie)
		expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(600)
	})
})

afterAll(async () => {
	await pool.end()
})
