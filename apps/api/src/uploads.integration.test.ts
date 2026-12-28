import { pool } from '@faufil/db'
import sharp from 'sharp'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from './index'
import { pngFile, signUpAndGetCookie } from './uploads-test-helpers'

describe('POST /api/uploads', () => {
	it('rejects an unauthenticated upload (401)', async () => {
		const formData = new FormData()
		formData.set('file', pngFile())

		const res = await app.request('/api/uploads', { method: 'POST', body: formData })

		expect(res.status).toBe(401)
	})

	it('accepts a valid image upload, returning a URL that serves it back as webp', async () => {
		const cookie = await signUpAndGetCookie()
		const png = await sharp({
			create: { width: 20, height: 20, channels: 3, background: { r: 255, g: 0, b: 0 } },
		})
			.png()
			.toBuffer()
		const formData = new FormData()
		formData.set('file', new File([png], 'avatar.png', { type: 'image/png' }))

		const uploadRes = await app.request('/api/uploads', {
			method: 'POST',
			headers: { Cookie: cookie },
			body: formData,
		})

		expect(uploadRes.status).toBe(200)
		const { url } = (await uploadRes.json()) as { url: string }
		expect(url).toMatch(/\/api\/uploads\/files\/[0-9a-f-]+\.webp$/)

		const path = new URL(url).pathname
		const fetchRes = await app.request(path, { headers: { Cookie: cookie } })
		expect(fetchRes.status).toBe(200)
		expect(fetchRes.headers.get('content-type')).toBe('image/webp')
	})

	it('rejects an unsupported MIME type (400)', async () => {
		const cookie = await signUpAndGetCookie()
		const formData = new FormData()
		formData.set('file', new File([new Uint8Array(10)], 'note.txt', { type: 'text/plain' }))

		const res = await app.request('/api/uploads', {
			method: 'POST',
			headers: { Cookie: cookie },
			body: formData,
		})

		expect(res.status).toBe(400)
		expect(await res.json()).toEqual({ error: 'UNSUPPORTED_FILE_TYPE' })
	})
})

describe('GET /api/uploads/files/:filename', () => {
	it('rejects a request without a session (401)', async () => {
		const res = await app.request('/api/uploads/files/00000000-0000-0000-0000-000000000000.webp')

		expect(res.status).toBe(401)
	})

	it('rejects a path-traversal filename (404, before any filesystem access)', async () => {
		const cookie = await signUpAndGetCookie()

		const res = await app.request('/api/uploads/files/..%2F..%2F..%2Fetc%2Fpasswd', {
			headers: { Cookie: cookie },
		})

		expect(res.status).toBe(404)
	})
})

afterAll(async () => {
	await pool.end()
})
