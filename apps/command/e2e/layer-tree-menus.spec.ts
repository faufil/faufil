import { expect, test } from '@playwright/test'

import { clickAt, enterOperation } from './layer-drawing-helpers'

// Drawing and converting from the tree's menus, as layer-drawing.spec.ts
// does from the map's toolbar and the Objet's sheet.

// The labels asserted below are the French ones.
test.use({ locale: 'fr-FR' })

test('draw a line from the menu of a sub-layer', async ({ page }) => {
	await enterOperation(page)
	const panel = page.getByTestId('layers-panel')

	// A fresh Operation has an empty tree: a first stroke creates « Sans titre ».
	await page.getByRole('button', { name: 'Ligne' }).click()
	await clickAt(page, 300, 250)
	await clickAt(page, 380, 300)
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('layer-feature-sheet')).toBeVisible({ timeout: 20_000 })
	await page.getByTestId('layer-feature-sheet').getByRole('button', { name: 'Calques' }).click()

	await panel.getByRole('button', { name: 'Actions pour « Sans titre »' }).click()
	await page.getByRole('menuitem', { name: 'Nouveau sous-calque' }).click()

	await panel.getByRole('button', { name: 'Actions pour « Nouveau sous-calque »' }).click()
	await page.getByRole('menuitem', { name: 'Dessiner' }).click()
	await page.getByRole('menuitem', { name: 'Ligne' }).click()
	await expect(page.getByTestId('layer-draw-banner')).toContainText('Nouveau sous-calque')

	await clickAt(page, 400, 300)
	await clickAt(page, 520, 380)
	await clickAt(page, 640, 300)
	await page.keyboard.press('Enter')

	const sheet = page.getByTestId('layer-feature-sheet')
	await expect(sheet).toBeVisible({ timeout: 20_000 })
	await expect(sheet).toContainText('Nouveau sous-calque')
})

test('convert a polygon to a Zone from its menu in the tree', async ({ page }) => {
	await enterOperation(page)
	const panel = page.getByTestId('layers-panel')

	await page.getByRole('button', { name: 'Polygone' }).click()
	await clickAt(page, 400, 300)
	await clickAt(page, 560, 300)
	await clickAt(page, 560, 420)
	await page.keyboard.press('Enter')
	const sheet = page.getByTestId('layer-feature-sheet')
	await expect(sheet).toBeVisible({ timeout: 20_000 })
	await sheet.getByRole('button', { name: 'Calques' }).click()

	await panel.getByRole('button', { name: /^Actions pour « Nouveau polygone/ }).click()
	await page.getByRole('menuitem', { name: 'Convertir en Zone' }).click()
	await page.getByRole('dialog').getByRole('button', { name: 'Convertir' }).click()

	await expect(page.getByText('Zone créée.')).toBeVisible()
	await expect(panel).not.toContainText('Nouveau polygone')
})
