import path from 'node:path'

import { type Page, expect, request, test } from '@playwright/test'

import { goToProfile, loginAsNewUser } from './test-helpers'

// « Mon compte » captured next to 09-mon-compte.png in light, dark and English, with a
// phone and a second browser signed in to the same account.
const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2280-parametrage/impl')
const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`

const OTHER_DEVICES = [
	'okhttp/4.12.0',
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
]

async function signInElsewhere(email: string, password: string, origin: string) {
	for (const userAgent of OTHER_DEVICES) {
		const device = await request.newContext({
			baseURL: API_URL,
			userAgent,
			extraHTTPHeaders: { origin },
		})
		const signIn = await device.post('/api/auth/sign-in/email', { data: { email, password } })
		expect(signIn.ok()).toBe(true)
		await device.dispose()
	}
}

async function capture(page: Page, name: string) {
	await expect(
		page.locator('#appareils').getByText(/App Terrain sur Android|Field app on Android/),
	).toBeVisible()
	await page.screenshot({
		path: path.join(CAPTURE_DIR, `${name}.png`),
		fullPage: true,
		animations: 'disabled',
	})
}

test('« Mon compte » is captured in light, dark and English', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1000 })
	const { email, password } = await loginAsNewUser(page)
	await goToProfile(page)
	await signInElsewhere(email, password, new URL(page.url()).origin)
	await page.reload()
	// « Enregistré » next to the name, as in the design.
	await page.getByLabel('Nom', { exact: true }).fill('Claire Vernet')
	await page.getByLabel('Nom', { exact: true }).press('Enter')
	await expect(page.locator('#profil').getByText('Enregistré', { exact: true })).toBeVisible()
	await capture(page, '09-mon-compte')

	await page.evaluate(() => window.localStorage.setItem('faufil-theme', 'dark'))
	await page.reload()
	await capture(page, '09-mon-compte-dark')

	await page.evaluate(() => {
		window.localStorage.setItem('faufil-theme', 'light')
		window.localStorage.setItem('faufil-language', 'en')
	})
	await page.reload()
	await expect(page.getByRole('heading', { name: 'My account' })).toBeVisible()
	await capture(page, '09-mon-compte-en')
	await page.evaluate(() => window.localStorage.setItem('faufil-language', 'fr'))
})
