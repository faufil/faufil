import { createHash, createHmac, randomBytes } from 'node:crypto'
import { type APIRequestContext, type Page, expect, request, test } from '@playwright/test'

import { signUpTestUser } from './test-helpers'

// An Application (the QGIS plugin, seeded by migration 0120) asks a
// signed-out person for access. The person signs in with their code, accepts, the
// Application gets its tokens; then the person removes the access from their profile.
test.use({ locale: 'fr-FR' })

const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`
const WEB_URL = `http://localhost:${process.env.E2E_WEB_PORT ?? '5173'}`
const CLIENT_ID = 'faufil-qgis'
const CAPTURES = '../../docs/design-refs/2236-application-consent/impl'

// RFC 6238 with Better Auth's defaults (SHA-1, 6 digits, 30 s).
function totpCode(secret: string): string {
	const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
	let bits = ''
	for (const char of secret.replace(/=+$/, '').toUpperCase()) {
		bits += alphabet.indexOf(char).toString(2).padStart(5, '0')
	}
	const bytes: number[] = []
	for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2))
	const counter = Buffer.alloc(8)
	counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30)))
	const hmac = createHmac('sha1', Buffer.from(bytes)).update(counter).digest()
	const offset = (hmac[hmac.length - 1] ?? 0) & 0xf
	return ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0')
}

// A person with a password and two-factor authentication, signed out in the browser.
async function personWithTwoFactor() {
	const { email, password } = await signUpTestUser()
	const api = await request.newContext({ baseURL: API_URL, extraHTTPHeaders: { origin: WEB_URL } })
	expect((await api.post('/api/auth/sign-in/email', { data: { email, password } })).ok()).toBe(true)
	const enabled = await api.post('/api/auth/two-factor/enable', { data: { password } })
	const { totpURI } = (await enabled.json()) as { totpURI: string }
	const secret = new URL(totpURI).searchParams.get('secret') ?? ''
	const verified = await api.post('/api/auth/two-factor/verify-totp', {
		data: { code: totpCode(secret) },
	})
	expect(verified.ok()).toBe(true)
	await api.dispose()
	return { email, password, secret }
}

// What the QGIS plugin does: a PKCE pair and a loopback address on a free port.
function application() {
	const verifier = randomBytes(32).toString('base64url')
	const challenge = createHash('sha256').update(verifier).digest('base64url')
	const redirectUri = `http://127.0.0.1:${20000 + Math.floor(Math.random() * 40000)}/callback`
	const query = new URLSearchParams({
		response_type: 'code',
		client_id: CLIENT_ID,
		redirect_uri: redirectUri,
		scope: 'operations:read layers:read layers:write offline_access',
		state: 'state-e2e',
		code_challenge: challenge,
		code_challenge_method: 'S256',
	})
	return { verifier, redirectUri, authorizeUrl: `${API_URL}/api/auth/oauth2/authorize?${query}` }
}

// Nothing listens on the loopback port in the test: answer for the plugin.
async function catchCallback(page: Page, redirectUri: string): Promise<() => Promise<URL>> {
	let resolve: (url: URL) => void = () => {}
	const reached = new Promise<URL>((done) => {
		resolve = done
	})
	await page.route(`${redirectUri}**`, async (route) => {
		resolve(new URL(route.request().url()))
		await route.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' })
	})
	return () => reached
}

async function signInWithCode(page: Page, person: Awaited<ReturnType<typeof personWithTwoFactor>>) {
	await expect(page).toHaveURL(new RegExp(`^${WEB_URL}/login\\?.*sig=`))
	await page.getByLabel('Email').fill(person.email)
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(person.password)
	await page.getByRole('button', { name: 'Se connecter' }).click()
	await page.getByLabel('Code de vérification').fill(totpCode(person.secret))
	await page.getByRole('button', { name: 'Vérifier' }).click()
}

async function tokenRequest(api: APIRequestContext, form: Record<string, string>) {
	return api.post(`${API_URL}/api/auth/oauth2/token`, { form: { client_id: CLIENT_ID, ...form } })
}

async function capture(page: Page, name: string) {
	for (const theme of ['light', 'dark'] as const) {
		await page.evaluate(
			(dark) => document.documentElement.classList.toggle('dark', dark),
			theme === 'dark',
		)
		await page.screenshot({ path: `${CAPTURES}/${name}-${theme}.png`, fullPage: true })
	}
	await page.evaluate(() => document.documentElement.classList.remove('dark'))
}

test('a signed-out person signs in with their code, allows the Application, then removes its access', async ({
	page,
	request: api,
}) => {
	const person = await personWithTwoFactor()
	const app = application()
	const callback = await catchCallback(page, app.redirectUri)

	await page.goto(app.authorizeUrl)
	await signInWithCode(page, person)

	await page.waitForURL(new RegExp(`^${WEB_URL}/oauth/consent\\?`)) // a full load
	await expect(page.getByRole('heading', { name: 'Autoriser QGIS ?' })).toBeVisible()
	await expect(page.getByText(`QGIS pourra agir avec votre compte ${person.email}.`)).toBeVisible()
	await expect(page.getByRole('listitem')).toHaveText([
		'Voir vos opérations',
		'Voir les calques',
		'Modifier les calques',
	])
	await page.setViewportSize({ width: 360, height: 740 })
	await capture(page, 'consent-360')
	await page.setViewportSize({ width: 1280, height: 800 })

	await page.getByRole('button', { name: 'Autoriser' }).click()
	const back = await callback()
	expect(back.searchParams.get('state')).toBe('state-e2e')
	const code = back.searchParams.get('code') ?? ''
	const tokens = await tokenRequest(api, {
		grant_type: 'authorization_code',
		code,
		redirect_uri: app.redirectUri,
		code_verifier: app.verifier,
	})
	expect(tokens.status()).toBe(200)
	const { refresh_token } = (await tokens.json()) as { refresh_token: string }

	await page.goto(`${WEB_URL}/profile`)
	const section = page.locator('[data-slot="card"]', { hasText: 'Applications autorisées' })
	await expect(section.getByText('QGIS', { exact: true })).toBeVisible()
	await expect(
		section.getByText('Voir vos opérations, Voir les calques, Modifier les calques'),
	).toBeVisible()
	await section.scrollIntoViewIfNeeded()
	for (const theme of ['light', 'dark'] as const) {
		await page.evaluate(
			(dark) => document.documentElement.classList.toggle('dark', dark),
			theme === 'dark',
		)
		await section.screenshot({ path: `${CAPTURES}/profile-section-${theme}.png` })
	}
	await page.evaluate(() => document.documentElement.classList.remove('dark'))

	await section.getByRole('button', { name: "Retirer l'accès" }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: "Retirer l'accès" }).click()
	await expect(page.getByText('Applications autorisées')).toHaveCount(0)

	const refused = await tokenRequest(api, { grant_type: 'refresh_token', refresh_token })
	expect(refused.ok()).toBe(false)
})

test('« Refuser » sends access_denied back to the Application', async ({ page }) => {
	const person = await personWithTwoFactor()
	const app = application()
	const callback = await catchCallback(page, app.redirectUri)

	await page.goto(app.authorizeUrl)
	await signInWithCode(page, person)
	await page.getByRole('button', { name: 'Refuser' }).click()

	const back = await callback()
	expect(back.searchParams.get('error')).toBe('access_denied')
	expect(back.searchParams.get('state')).toBe('state-e2e')
	expect(back.searchParams.has('code')).toBe(false)
})
