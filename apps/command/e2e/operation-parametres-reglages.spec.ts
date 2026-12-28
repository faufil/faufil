import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// The four Réglages pages (Général, Zone et itinéraires, Autorisations,
// SOS et solo) render, and are captured next to the op-07/08/09/12 mockups.
const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/1602-parametres-organisation/impl',
)

async function createOperationAndEnter(page: Page) {
	const orgName = `E2E Reglages Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(`E2E Reglages Op ${crypto.randomUUID()}`)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: /^E2E Reglages Op/ }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

test('the four Réglages pages render and are captured', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)

	for (const [segment, file] of [
		['general', 'op-12-general.png'],
		['zone', 'op-09-zone-et-itineraires.png'],
		['autorisations', 'op-07-autorisations.png'],
		['securite', 'op-08-sos-et-solo.png'],
	] as const) {
		await page.goto(`/operations/${operationId}/parametres/${segment}`)
		await expect(page.getByRole('navigation', { name: 'Paramètres' })).toBeVisible()
		await page.waitForTimeout(1500)
		await page.screenshot({ path: path.join(CAPTURE_DIR, file), animations: 'disabled' })
	}
})
