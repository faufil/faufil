import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// « Ajouter depuis une activité » on the Types pages of the Modèles, next to the mockup
// (docs/design-refs/2348-activites/renders/05-ajouter-depuis-une-activite.png), in light, dark
// and English.
test.use({ deviceScaleFactor: 2 })

const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2348-activites/impl')

async function createGeneralOrganization(page: Page) {
	const orgName = `E2E Add Activity Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	await expect(page).toHaveURL(/\/organizations\/[^/]+\/operations$/)
	return new URL(page.url()).pathname.split('/')[2]
}

test('« Course et événement » adds its Types after those of « Général »', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const organizationId = await createGeneralOrganization(page)

	for (const [theme, language, file, open] of [
		['dark', 'fr', '2351-05-sombre.png', 'Ajouter depuis une activité'],
		['light', 'en', '2351-05-anglais.png', 'Add from an activity'],
		['light', 'fr', '2351-05-ajouter-depuis-une-activite.png', 'Ajouter depuis une activité'],
	] as const) {
		await page.evaluate(
			([t, l]) => {
				window.localStorage.setItem('faufil-theme', t)
				window.localStorage.setItem('faufil-language', l)
			},
			[theme, language],
		)
		await page.goto(`/organizations/${organizationId}/models/poi-types`)
		await page.getByRole('button', { name: open }).click()
		const dialog = page.getByRole('dialog')
		await dialog.getByLabel(language === 'en' ? 'Activity' : 'Activité').selectOption('event')
		await page.waitForTimeout(300)
		await page.screenshot({ path: path.join(CAPTURE_DIR, file), animations: 'disabled' })
		if (language === 'fr' && theme === 'light') break
		await page.keyboard.press('Escape')
	}

	// « Général » already has Point de rassemblement, Poste de secours, Poste de commandement and
	// Véhicule: 14 of the 18 Types of « Course et événement » start checked.
	const dialog = page.getByRole('dialog')
	await expect(dialog.getByRole('checkbox', { name: /Poste de commandement/ })).toBeDisabled()
	await dialog.getByRole('checkbox', { name: /Moto/ }).uncheck()
	await dialog.getByRole('button', { name: 'Ajouter 13 types' }).click()
	await expect(page.getByText('13 types ajoutés')).toBeVisible()
	await expect(dialog).toHaveCount(0)

	// The new POI Types come after those of « Général », in catalogue order.
	const general = page.getByText('Point de rassemblement', { exact: true })
	const last = page.getByText('Accès des secours', { exact: true })
	await expect(last).toBeVisible()
	const [generalBox, lastBox] = [await general.boundingBox(), await last.boundingBox()]
	expect(lastBox?.y).toBeGreaterThan(generalBox?.y ?? Number.POSITIVE_INFINITY)
	await page.goto(`/organizations/${organizationId}/models/asset-types`)
	await expect(page.getByText('Ambulance', { exact: true })).toBeVisible()
	await expect(page.getByText('Moto', { exact: true })).toHaveCount(0)
})
