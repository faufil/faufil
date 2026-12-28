import { expect, test } from '@playwright/test'

import { mapCanvasPoint, setUpOperationWithAssetAndPoi } from './test-helpers'

// /§6 — Alt+right-click's own shortcut and "Conserver ce point", split out
// of poi-context-menu.spec.ts once this coverage pushed that file past its file-size baseline.

test('Alt + clic droit sur un POI existant dépêche directement, sans ouvrir de menu', async ({
	page,
}) => {
	const { assetName, assetMarker, poiMarker } = await setUpOperationWithAssetAndPoi(page)
	const menu = page.getByTestId('poi-context-menu')

	await assetMarker.click()
	await page.keyboard.down('Alt')
	await poiMarker.click({ button: 'right' })
	await page.keyboard.up('Alt')
	await expect(menu).toBeHidden()

	await poiMarker.click({ button: 'right' })
	await page.getByRole('button', { name: 'Assigner un Moyen' }).click()
	const dialog = page.getByRole('dialog')
	await expect(
		dialog.locator('label', { hasText: assetName }).locator('input[type="checkbox"]'),
	).toBeChecked()
	await page.keyboard.press('Escape')
})

test('Alt + clic droit sur un POI, sélection vide : menu ordinaire, rien de dépêché', async ({
	page,
}) => {
	const { poiMarker } = await setUpOperationWithAssetAndPoi(page)
	const menu = page.getByTestId('poi-context-menu')

	await page.keyboard.down('Alt')
	await poiMarker.click({ button: 'right' })
	await page.keyboard.up('Alt')
	await expect(menu).toBeVisible()
})

// /§6 — "Conserver ce point" only exists on a temporary POI, and is
// the only door back to permanent.
test("Conserver ce point : absent d'un POI ordinaire, rend permanent un POI temporaire", async ({
	page,
}) => {
	const { assetMarker, poiMarker: ordinaryPoiMarker } = await setUpOperationWithAssetAndPoi(page)
	const menu = page.getByTestId('poi-context-menu')

	// An ordinary (manually catalogued) POI never carries the escape hatch.
	await ordinaryPoiMarker.click({ button: 'right' })
	await expect(menu.getByRole('button', { name: 'Conserver ce point' })).toHaveCount(0)
	await page.keyboard.press('Escape')

	// Pose a temporary one via the map's own "Aller ici" menu item.
	await assetMarker.click()
	const point = await mapCanvasPoint(page, 60, 60)
	const mapMenu = page.getByTestId('map-context-menu')
	await expect(async () => {
		await page.mouse.click(point.x, point.y, { button: 'right' })
		await expect(mapMenu).toBeVisible({ timeout: 300 })
	}).toPass({ timeout: 10_000 })
	await mapMenu.getByRole('button', { name: 'Aller ici' }).click()
	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: 'Destination' })
	await expect(poiMarker).toBeVisible()

	await poiMarker.click({ button: 'right' })
	const keepButton = menu.getByRole('button', { name: 'Conserver ce point' })
	await expect(keepButton).toBeVisible()
	await keepButton.click()
	await expect(menu).toBeHidden()

	// End the dispatch: a kept POI survives it (unlike the two-Moyens flow test, which
	// never keeps its own POI and checks the opposite outcome).
	await poiMarker.click({ button: 'right' })
	await page.getByRole('button', { name: 'Assigner un Moyen' }).click()
	const dialog = page.getByRole('dialog')
	// The box follows the server: it clears once the unassign lands.
	const box = dialog.locator('input[type="checkbox"]')
	await box.click()
	await expect(box).not.toBeChecked()
	await page.keyboard.press('Escape')
	await expect(poiMarker).toBeVisible()
	// The menu no longer offers to keep an already-permanent point.
	await poiMarker.click({ button: 'right' })
	await expect(menu.getByRole('button', { name: 'Conserver ce point' })).toHaveCount(0)
})
