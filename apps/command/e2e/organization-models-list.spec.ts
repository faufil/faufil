import path from 'node:path'

import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// The Modèles pages of the Organization as lists: create, edit, reorder and
// delete a Template still work, through the row's ⋯. Captured next to org-03/org-04.
const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/1602-parametres-organisation/impl',
)

test('Models: Type Templates as a list, statuses, captures', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)

	const orgName = `E2E Models Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	const organizationId = new URL(page.url()).pathname.split('/')[2]

	await page.goto(`/organizations/${organizationId}/models/asset-types`)
	await expect(page.getByRole('heading', { name: 'Types de moyens' })).toBeVisible()
	await expect(page.getByText('Copiés dans chaque', { exact: false })).toBeVisible()

	// Create.
	const name = `Quad ${crypto.randomUUID().slice(0, 6)}`
	await page.getByRole('button', { name: 'Créer un type' }).click()
	await page.getByRole('dialog').getByLabel('Nom').fill(name)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer un type' }).click()
	await expect(page.getByText(name, { exact: true })).toBeVisible()

	// Edit, through ⋯.
	const renamed = `${name} bis`
	await page.getByRole('button', { name: 'Actions' }).last().click()
	await page.getByRole('menuitem', { name: 'Modifier' }).click()
	await page.getByRole('dialog').getByLabel('Nom').fill(renamed)
	await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByText(renamed, { exact: true })).toBeVisible()

	// Reorder: drag the last row's handle onto the first row, to an absolute target
	// (a relative drag compounds under load). The new order survives a reload.
	const names = () => page.locator('[aria-roledescription="sortable"] + div').allInnerTexts()
	const before = await names()
	const handles = page.getByRole('button', { name: 'Réordonner' })
	const from = await handles.last().boundingBox()
	const to = await handles.first().boundingBox()
	if (!from || !to) throw new Error('drag handles not laid out')
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
	await page.mouse.down()
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 - 4, { steps: 20 })
	await page.mouse.up()
	await expect.poll(names).not.toEqual(before)
	const after = await names()
	await page.reload()
	await expect.poll(names).toEqual(after)

	// Capture with a row's ⋯ open, as org-03.
	await page.getByRole('button', { name: 'Actions' }).nth(1).click()
	await expect(page.getByRole('menuitem', { name: 'Supprimer' })).toBeVisible()
	await page.waitForTimeout(500)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, 'org-03-modeles-types-de-moyens.png'),
		animations: 'disabled',
	})
	await page.keyboard.press('Escape')

	// Delete.
	await page
		.getByText(renamed, { exact: true })
		.locator('xpath=ancestor::div[contains(@class, "py-2.5")][1]')
		.getByRole('button', { name: 'Actions' })
		.click()
	await page.getByRole('menuitem', { name: 'Supprimer' }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
	await expect(page.getByText(renamed, { exact: true })).toHaveCount(0)

	// The five fixed statuses, as org-04.
	await page.goto(`/organizations/${organizationId}/models/statuses`)
	await expect(page.getByText('Prêt à partir')).toBeVisible()
	await expect(page.getByRole('button', { name: /^Modifier / })).toHaveCount(5)
	await page.waitForTimeout(500)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, 'org-04-modeles-statuts.png'),
		animations: 'disabled',
	})
})
