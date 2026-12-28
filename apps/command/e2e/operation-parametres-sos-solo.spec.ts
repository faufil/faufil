import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// SOS et solo on the common setting rules: a refused value keeps its reason, a saved one
// says « Enregistré », and the page is captured next to 02-sos-et-solo.png in light, dark and
// English.
const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2280-parametrage/impl')

async function createOperationAndEnter(page: Page) {
	const orgName = `E2E SOS Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(`E2E SOS Op ${crypto.randomUUID()}`)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: /^E2E SOS Op/ }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

test('SOS et solo saves each setting, explains a refusal, and is captured', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 1000 })
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)
	await page.goto(`/operations/${operationId}/parametres/securite`)

	await page.getByRole('button', { name: 'Ajouter' }).click()
	await page.getByRole('searchbox').press('Tab')
	await page.keyboard.press('Enter')
	await expect(page.getByRole('button', { name: /^Retirer / })).toBeVisible()

	const solo = page.getByRole('switch', { name: 'Sortie en solo' })
	await solo.click()
	await expect(solo).toBeFocused()
	await expect(page.getByRole('list', { name: "Étapes d'un check-in manqué" })).toBeVisible()

	const checkIn = page.getByLabel('Check-in toutes les')
	await checkIn.fill('0')
	await checkIn.press('Tab')
	await expect(page.getByText(/Entre 1 et 1\s440 min\./)).toBeVisible()
	await expect(checkIn).toHaveValue('0')

	await checkIn.fill('45')
	await checkIn.press('Enter')
	await expect(page.getByText('Enregistré').last()).toBeVisible()
	await expect(page.getByText('toutes les 45 min')).toBeVisible()
	await expect(page.getByText('après 50 min')).toBeVisible()
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '02-sos-et-solo.png'),
		animations: 'disabled',
	})

	await page.evaluate(() => window.localStorage.setItem('faufil-theme', 'dark'))
	await page.reload()
	await expect(page.getByRole('list', { name: "Étapes d'un check-in manqué" })).toBeVisible()
	await expect(page.getByRole('button', { name: /^Retirer / })).toBeVisible()
	await expect(page.getByLabel('Check-in toutes les')).toBeEnabled()
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '02-sos-et-solo-dark.png'),
		animations: 'disabled',
	})

	await page.evaluate(() => {
		window.localStorage.setItem('faufil-theme', 'light')
		window.localStorage.setItem('faufil-language', 'en')
	})
	await page.reload()
	await expect(page.getByRole('list', { name: 'Steps of a missed check-in' })).toBeVisible()
	await expect(page.getByRole('button', { name: /^Remove / })).toBeVisible()
	await expect(page.getByLabel('Check-in every')).toBeEnabled()
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '02-sos-et-solo-en.png'),
		animations: 'disabled',
	})
})
