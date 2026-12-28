import path from 'node:path'

import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// The Type pages as lists: a Template created after the Operation comes in
// with "Reprendre un modèle", a Type goes back out with "Enregistrer comme modèle".
// Captured next to the op-10/op-11 mockups.
const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/1602-parametres-organisation/impl',
)

test('Types: copy from the Templates, save as a Template, captures', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)

	const orgName = `E2E Types Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	const organizationId = new URL(page.url()).pathname.split('/')[2]
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(`E2E Types Op ${crypto.randomUUID()}`)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: /^E2E Types Op/ }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	const operationId = new URL(page.url()).pathname.split('/')[2]

	// A Template created after the Operation.
	const templateName = `Quad ${crypto.randomUUID().slice(0, 6)}`
	await page.goto(`/organizations/${organizationId}/models/asset-types`)
	await page.getByRole('button', { name: 'Créer un type' }).click()
	await page.getByRole('dialog').getByLabel('Nom').fill(templateName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer un type' }).click()
	await expect(page.getByText(templateName)).toBeVisible()

	await page.goto(`/operations/${operationId}/parametres/types-moyens`)
	await page.getByRole('button', { name: 'Reprendre un modèle' }).click()
	await page.getByRole('dialog').getByText(templateName).click()
	await page.getByRole('dialog').getByRole('button', { name: 'Copier 1 modèle' }).click()
	const row = page.locator('main, body').getByText(templateName, { exact: true })
	await expect(row).toBeVisible()

	// And back out, as a new Template of the Organization.
	await page.getByRole('button', { name: 'Actions' }).last().click()
	await expect(page.getByRole('menuitem', { name: 'Enregistrer comme modèle' })).toBeVisible()
	await page.waitForTimeout(500)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, 'op-11-types-de-moyens.png'),
		animations: 'disabled',
	})
	await page.getByRole('menuitem', { name: 'Enregistrer comme modèle' }).click()
	await expect(page.getByText('Modèle enregistré')).toBeVisible()

	await page.goto(`/operations/${operationId}/parametres/types-zones`)
	await expect(page.getByRole('navigation', { name: 'Paramètres' })).toBeVisible()
	await page.waitForTimeout(1000)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, 'op-11-types-de-zones.png'),
		animations: 'disabled',
	})

	await page.goto(`/operations/${operationId}/parametres/types-poi`)
	await page.getByRole('button', { name: 'Actions' }).first().click()
	await page.getByRole('menuitem', { name: 'Modifier' }).click()
	await expect(page.getByText('Aperçu sur la carte')).toBeVisible()
	await page.waitForTimeout(500)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, 'op-10-types-de-poi.png'),
		animations: 'disabled',
	})
})
