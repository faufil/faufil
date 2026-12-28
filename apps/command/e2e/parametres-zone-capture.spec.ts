import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// Paramètres › Zone et itinéraires next to the mockup
// (docs/design-refs/2280-parametrage/renders/01-zone-et-itineraires.png), in light, dark
// and English.
test.use({ deviceScaleFactor: 2 })

const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2280-parametrage/impl')

async function createOperationAndEnter(page: Page) {
	await createOrgAndEnter(page, 'E2E Zone Org')
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(`E2E Zone Op ${crypto.randomUUID()}`)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: /^E2E Zone Op/ }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

test('Zone et itinéraires is captured in light, dark and English', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)

	await page.goto(`/operations/${operationId}/parametres/zone`)
	await page.getByRole('button', { name: 'Coordonnées' }).click()
	await page.getByLabel('Ouest', { exact: true }).fill('5.3')
	await page.getByLabel('Sud', { exact: true }).fill('44.7')
	await page.getByLabel('Est', { exact: true }).fill('5.46')
	await page.getByLabel('Nord', { exact: true }).fill('44.81')
	await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
	await expect(page.getByText('Modifié', { exact: true })).toHaveCount(0)

	for (const [theme, language, file] of [
		['light', 'fr', '01-zone-et-itineraires-light.png'],
		['dark', 'fr', '01-zone-et-itineraires-dark.png'],
		['light', 'en', '01-zone-et-itineraires-en.png'],
	] as const) {
		await page.evaluate(
			([t, l]) => {
				window.localStorage.setItem('faufil-theme', t)
				window.localStorage.setItem('faufil-language', l)
			},
			[theme, language],
		)
		await page.goto(`/operations/${operationId}/parametres/zone`)
		await expect(page.getByTestId('perimeter-map').locator('.maplibregl-canvas')).toBeVisible()
		await page.waitForTimeout(2500)
		await page.screenshot({ path: path.join(CAPTURE_DIR, file), animations: 'disabled' })
	}
})
