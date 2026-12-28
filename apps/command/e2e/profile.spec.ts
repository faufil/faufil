import { expect, test } from '@playwright/test'
import { authenticator } from 'otplib'

import { goToProfile, loginAsNewUser, logout } from './test-helpers'

test('updates the display name from the profile page', async ({ page }) => {
	await loginAsNewUser(page)
	await goToProfile(page)
	await expect(page.getByRole('heading', { name: 'Mon compte' })).toBeVisible()

	await page.getByLabel('Nom', { exact: true }).fill('Renamed E2E User')
	await page.getByLabel('Nom', { exact: true }).press('Enter')
	await expect(page.locator('#profil').getByText('Enregistré', { exact: true })).toBeVisible()
})

test('enables 2FA, requires it at next login, and accepts a backup code as fallback', async ({
	page,
}) => {
	const { email, password } = await loginAsNewUser(page)
	await goToProfile(page)

	await page.getByRole('button', { name: 'Activer' }).click()
	await page.getByLabel('Confirmez avec votre mot de passe').fill(password)
	await page.getByRole('button', { name: 'Continuer' }).click()

	const secret = await page.locator('p.font-mono').first().textContent()
	if (!secret) throw new Error('TOTP secret not found on the enable-2FA screen')
	const backupCode = await page.locator('#connexion ul li').first().textContent()
	if (!backupCode) throw new Error('backup code not found on the enable-2FA screen')

	const code = authenticator.generate(secret.trim())
	await page.getByLabel('Code de vérification').fill(code)
	await page.getByRole('button', { name: 'Activer la double authentification' }).click()
	await expect(page.getByText('La double authentification est activée')).toBeVisible()

	await logout(page)
	await expect(page).toHaveURL('/login')

	await page.getByLabel('Email').fill(email)
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(password)
	await page.getByRole('button', { name: 'Se connecter' }).click()
	await expect(page.getByLabel('Code de vérification')).toBeVisible()

	await page.getByRole('button', { name: 'Utiliser un code de secours' }).click()
	await page.getByLabel('Code de vérification').fill(backupCode.trim())
	await page.getByRole('button', { name: 'Vérifier' }).click()
	await expect(page).toHaveURL('/')
})

test('shows the app build version and the connected API version', async ({ page }) => {
	await loginAsNewUser(page)
	await goToProfile(page)

	// One line at the bottom of the page.
	await expect(page.getByText('À propos', { exact: true })).toBeVisible()
	await expect(page.getByText('Faufil Coordination :')).toBeVisible()
	await expect(page.getByText('API :')).toBeVisible()
})
