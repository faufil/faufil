import { type Locator, type Page, expect, test } from '@playwright/test'

import { setUpOperationWithAssetAndPoi } from './test-helpers'

// Same technique as operation-workspace.spec.ts's own dragMarker — maplibre-gl's
// marker drag needs a real pause between steps for its drag-threshold detection.
async function dragMarker(page: Page, marker: Locator, dx: number, dy: number) {
	const box = await marker.boundingBox()
	if (!box) throw new Error('marker not measurable')
	const startX = box.x + box.width / 2
	const startY = box.y + box.height / 2
	await page.mouse.move(startX, startY)
	await page.waitForTimeout(150)
	await page.mouse.down()
	const steps = 8
	for (let i = 1; i <= steps; i++) {
		await page.mouse.move(startX + (dx * i) / steps, startY + (dy * i) / steps)
		await page.waitForTimeout(30)
	}
	await page.mouse.up()
}

test('menu POI : Centrer sur la carte renommé, Editer, Aller ici masqué sans sélection', async ({
	page,
}) => {
	const { poiName, poiMarker } = await setUpOperationWithAssetAndPoi(page)
	const menu = page.getByTestId('poi-context-menu')

	await poiMarker.click({ button: 'right' })
	await expect(menu).toBeVisible()
	await expect(menu.getByRole('button', { name: 'Centrer sur la carte' })).toBeVisible()
	// No selection yet — the bulk-dispatch action stays hidden.
	await expect(menu.getByRole('button', { name: 'Aller ici' })).toHaveCount(0)

	await menu.getByRole('button', { name: 'Modifier' }).click()
	const editDialog = page.getByRole('dialog')
	await expect(editDialog.getByLabel('Nom')).toHaveValue(poiName)
	const renamed = `${poiName} renamed`
	await editDialog.getByLabel('Nom').fill(renamed)
	await editDialog.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByTestId('poi-marker').filter({ hasText: renamed })).toBeVisible()
})

test('menu POI : Aller ici assigne la sélection immédiatement et la vide', async ({ page }) => {
	const { assetName, assetMarker, poiMarker } = await setUpOperationWithAssetAndPoi(page)
	const menu = page.getByTestId('poi-context-menu')

	// Select the Moyen, then right-click the POI: "Aller ici" appears and dispatches
	// straight away — no intermediate picker dialog.
	await assetMarker.click()
	await poiMarker.click({ button: 'right' })
	await expect(menu).toBeVisible()
	const goHereButton = menu.getByRole('button', { name: 'Aller ici' })
	await expect(goHereButton).toBeVisible()
	await goHereButton.click()
	await expect(menu).toBeHidden()

	// Verify server-side: the POI's "Assigner un Moyen" dialog shows the Moyen checked.
	await poiMarker.click({ button: 'right' })
	await page.getByRole('button', { name: 'Assigner un Moyen' }).click()
	const reverseDialog = page.getByRole('dialog')
	await expect(
		reverseDialog.locator('label', { hasText: assetName }).locator('input[type="checkbox"]'),
	).toBeChecked()
	await page.keyboard.press('Escape')

	// Selection was cleared by the bulk dispatch: right-clicking the Moyen now opens
	// the single-item menu, and re-right-clicking the POI hides "Aller ici" again.
	await assetMarker.click({ button: 'right' })
	await expect(page.getByTestId('asset-context-menu')).toBeVisible()
	await page.keyboard.press('Escape')
	await poiMarker.click({ button: 'right' })
	await expect(menu.getByRole('button', { name: 'Aller ici' })).toHaveCount(0)
})
