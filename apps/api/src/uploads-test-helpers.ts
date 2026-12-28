import { auth } from '@faufil/db'

import { app } from './index'

export async function signUpAndGetCookie(): Promise<string> {
	const email = `uploads-test-${crypto.randomUUID()}@example.test`
	const password = 'correct-horse-battery-staple'
	// The public HTTP sign-up route is closed, so create the account
	// via the server-side API (still allowed for guarded flows/fixtures), then sign IN
	// over HTTP to obtain the session cookie these upload tests need.
	await auth.api.signUpEmail({ body: { email, password, name: 'Uploads Test' } })
	const res = await app.request('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
		body: JSON.stringify({ email, password }),
	})
	const setCookie = res.headers.get('set-cookie')
	if (!setCookie) throw new Error('sign-in did not set a session cookie')
	// Only need the name=value pair, not the attributes (Path, HttpOnly, etc.)
	return setCookie.split(';')[0] as string
}

/** `sizeBytes` of zeros declared as a PNG: passes the MIME check, not sharp. */
export function pngFile(sizeBytes = 100): File {
	return new File([new Uint8Array(sizeBytes)], 'avatar.png', { type: 'image/png' })
}

export function postUpload(cookie: string, file: File = pngFile()): Promise<Response> {
	const formData = new FormData()
	formData.set('file', file)
	return Promise.resolve(
		app.request('/api/uploads', { method: 'POST', headers: { Cookie: cookie }, body: formData }),
	)
}
