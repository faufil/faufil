import { type APIRequestContext, expect, request, test } from '@playwright/test'

import { goToProfile, loginAsNewUser } from './test-helpers'

// « Appareils »: « Déconnecter les autres » leaves the same trace as a single revocation,
// so a phone among them wipes itself, and the session in use goes on.
const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`

// A phone signed in to the same account: the App Terrain's agent and its bearer token.
async function signInPhone(email: string, password: string, origin: string) {
	const phone = await request.newContext({
		baseURL: API_URL,
		userAgent: 'okhttp/4.12.0',
		extraHTTPHeaders: { origin },
	})
	const signIn = await phone.post('/api/auth/sign-in/email', { data: { email, password } })
	expect(signIn.ok()).toBe(true)
	const token = signIn.headers()['set-auth-token']
	if (!token) throw new Error('no bearer token from sign-in')
	return { phone, authorization: `Bearer ${token}` }
}

async function listSessions(phone: APIRequestContext, authorization: string) {
	return phone.get('/trpc/session.listMine', { headers: { authorization } })
}

test('« Déconnecter les autres » revokes the phone and keeps this session', async ({ page }) => {
	const { email, password } = await loginAsNewUser(page)
	await goToProfile(page)
	const { phone, authorization } = await signInPhone(email, password, new URL(page.url()).origin)
	expect((await listSessions(phone, authorization)).status()).toBe(200)

	await page.reload()
	const devices = page.locator('#appareils')
	await expect(devices.getByText('App Terrain sur Android')).toBeVisible()
	await expect(devices.getByText('Cet appareil')).toBeVisible()
	await devices.getByRole('button', { name: 'Déconnecter les autres' }).click()
	await page
		.getByRole('alertdialog')
		.getByRole('button', { name: 'Déconnecter les autres' })
		.click()
	await expect(devices.getByText('App Terrain sur Android')).toHaveCount(0)

	// The phone gets the same answer as after a single revocation, so it wipes itself.
	const after = await listSessions(phone, authorization)
	expect(after.status()).toBe(401)
	const body = (await after.json()) as { error: { data?: { sessionRevokedCode?: string } } }
	expect(body.error.data?.sessionRevokedCode).toBe('SESSION_REVOKED')

	// This session goes on.
	await page.reload()
	await expect(page.getByRole('heading', { name: 'Mon compte' })).toBeVisible()
	await expect(devices.getByText('Cet appareil')).toBeVisible()
	await phone.dispose()
})
