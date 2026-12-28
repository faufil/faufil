import { expect, test } from '@playwright/test'

import { setUpOperationWithTwoPlacedAssets } from './selection-bar-helpers'
import { mapCanvasPoint } from './test-helpers'

// French selectors: pin the browser's locale.
test.use({ locale: 'fr-FR' })

test('barre de sélection : compteur, la croix vide la sélection', async ({ page }) => {
	const { asset1Marker, asset2Marker } = await setUpOperationWithTwoPlacedAssets(page)
	const bar = page.getByTestId('selection-bar')

	await expect(bar).toBeHidden()

	await asset1Marker.click()
	await expect(bar).toBeVisible()
	await expect(bar).toContainText('1 moyen sélectionné')

	await asset2Marker.click()
	await expect(bar).toContainText('2 moyens sélectionnés')

	await bar.getByRole('button', { name: 'Vider la sélection (Échap)' }).click()
	await expect(bar).toBeHidden()

	// Selection was cleared along with the bar: right-clicking a
	// Moyen now opens the single-item menu again, not the grouped one.
	await asset1Marker.click({ button: 'right' })
	await expect(page.getByTestId('asset-context-menu')).toBeVisible()
	await expect(page.getByTestId('asset-group-context-menu')).toBeHidden()
})

test('barre de sélection : cliquer une zone vide de la carte vide la sélection', async ({
	page,
}) => {
	const { asset1Marker } = await setUpOperationWithTwoPlacedAssets(page)
	const bar = page.getByTestId('selection-bar')

	await asset1Marker.click()
	await expect(bar).toBeVisible()

	// Far from the pinned-centre markers AND clear of the map controls: 30px in
	// lands on the style-switcher, so the canvas never saw the click and the selection
	// was never cleared. `mapCanvasPoint` fails loudly if that ever creeps back.
	const point = await mapCanvasPoint(page, 60, 60)
	await page.mouse.click(point.x, point.y)

	await expect(bar).toBeHidden()
})

test('barre de sélection : Échap ferme le menu ouvert avant de vider la sélection', async ({
	page,
}) => {
	const { asset1Marker } = await setUpOperationWithTwoPlacedAssets(page)
	const bar = page.getByTestId('selection-bar')
	const menu = page.getByTestId('map-context-menu')

	await asset1Marker.click()
	await expect(bar).toBeVisible()

	const point = await mapCanvasPoint(page, 60, 60)
	await page.mouse.click(point.x, point.y, { button: 'right' })
	await expect(menu).toBeVisible()

	await page.keyboard.press('Escape')
	await expect(menu).toBeHidden()
	await expect(bar).toBeVisible()

	await page.keyboard.press('Escape')
	await expect(bar).toBeHidden()
})
