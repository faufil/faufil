import { auth, pool } from '@faufil/db'
import sharp from 'sharp'
import { afterAll, describe, expect, it } from 'vitest'

import { app } from './index'

// An Android photo keeps its orientation as an EXIF tag, and `.webp()` drops every
// tag: without `.rotate()` first, a portrait profile photo would be stored on its side.
// Its own file so uploads.integration.test.ts stays under the size ratchet.

async function signInCookie(): Promise<string> {
	const email = `uploads-orientation-${crypto.randomUUID()}@example.test`
	const password = 'correct-horse-battery-staple'
	await auth.api.signUpEmail({ body: { email, password, name: 'Uploads Orientation' } })
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
		body: JSON.stringify({ email, password }),
	})
	const setCookie = res.headers.get('set-cookie')
	if (!setCookie) throw new Error('sign-in did not set a session cookie')
	return setCookie.split(';')[0] as string
}

describe('POST /api/uploads, photo orientation', () => {
	it('turns a photo the right way up before stripping its EXIF orientation', async () => {
		const cookie = await signInCookie()
		const jpeg = await sharp({
			create: { width: 40, height: 20, channels: 3, background: { r: 0, g: 128, b: 0 } },
		})
			.jpeg()
			.withMetadata({ orientation: 6 })
			.toBuffer()
		const formData = new FormData()
		formData.set('file', new File([jpeg], 'portrait.jpg', { type: 'image/jpeg' }))

		const uploadRes = await app.request('/api/uploads', {
			method: 'POST',
			headers: { Cookie: cookie },
			body: formData,
		})
		const { url } = (await uploadRes.json()) as { url: string }
		const fetchRes = await app.request(new URL(url).pathname, { headers: { Cookie: cookie } })
		const stored = await sharp(Buffer.from(await fetchRes.arrayBuffer())).metadata()

		expect({ width: stored.width, height: stored.height }).toEqual({ width: 20, height: 40 })
		expect(stored.orientation).toBeUndefined()
	})
})

afterAll(async () => {
	await pool.end()
})
