import { expect, test } from '@playwright/test'

import { waitForEmailLinkFor } from './maildev'
import { logout, signUpTestUser } from './test-helpers'

// The API base — same derivation as playwright.config.ts's API webServer, so a
// direct request hits whatever port the suite booted the API on.
const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`

// Verified rather than reviewed: public sign-up
// is closed for good. `apps/api/src/index.ts` returns 403
// SIGNUP_DISABLED unconditionally; e2e provisioning goes through the dev-only
// `provision:e2e-user` CLI instead (see test-helpers.ts). This guards against the
// route being quietly reopened "just for the tests".
test('the public sign-up route stays closed (403)', async ({ request }) => {
	const response = await request.post(`${API_URL}/api/auth/sign-up/email`, {
		data: {
			email: `e2e-signup-closed-${crypto.randomUUID()}@example.test`,
			password: 'correct-horse-battery-staple',
			name: 'Should Never Be Created',
		},
		failOnStatusCode: false,
	})
	expect(response.status()).toBe(403)
})

test('signs in via a magic link sent by email', async ({ page }) => {
	const { email } = await signUpTestUser()

	await page.goto('/login')
	await page.getByRole('tab', { name: 'Lien magique' }).click()
	await page.getByLabel('Email').fill(email)
	await page.getByRole('button', { name: 'M’envoyer un lien de connexion' }).click()
	await expect(
		page.getByText('un lien de connexion vient d’être envoyé', { exact: false }),
	).toBeVisible()

	const link = await waitForEmailLinkFor(email)
	await page.goto(link)
	await expect(page).toHaveURL('/')
})

test('resets a forgotten password via the emailed link', async ({ page }) => {
	const { email } = await signUpTestUser()

	await page.goto('/login')
	await page.getByRole('button', { name: 'Mot de passe oublié ?' }).click()
	await page.getByLabel('Email').fill(email)
	await page.getByRole('button', { name: 'Envoyer le lien de réinitialisation' }).click()
	await expect(
		page.getByText('un lien de réinitialisation vient d’être envoyé', { exact: false }),
	).toBeVisible()

	const link = await waitForEmailLinkFor(email)
	await page.goto(link)
	await expect(page.getByRole('heading', { name: 'Réinitialiser le mot de passe' })).toBeVisible()

	const newPassword = 'a-new-correct-horse-battery'
	await page.getByLabel('Nouveau mot de passe').fill(newPassword)
	await page.getByLabel('Confirmez le mot de passe').fill(newPassword)
	await page.getByRole('button', { name: 'Réinitialiser' }).click()
	// The reset signs the person straight in. Sign out, then back in with the new
	// password.
	await expect(page).toHaveURL('/')
	await logout(page)
	await expect(page).toHaveURL(/\/login/)
	await page.getByLabel('Email').fill(email)
	// See test-helpers.ts's loginAsNewUser for why this is getByRole, not getByLabel.
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(newPassword)
	await page.getByRole('button', { name: 'Se connecter' }).click()
	await expect(page).toHaveURL('/')
})
