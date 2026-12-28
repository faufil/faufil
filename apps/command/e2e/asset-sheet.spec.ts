import { expect, test } from '@playwright/test'

import { assetMarkerNamed } from './asset-row-helpers'
import { setUpOperationWithAssetAndPoi } from './test-helpers'

// The sheet of a Moyen takes the list's place in Pilotage, has its own
// address, and closes back onto the list (« ← Pilotage » or the browser's back button).
test('the sheet of a Moyen opens from the list and from the map, and has an address', async ({
	page,
}) => {
	const { assetName } = await setUpOperationWithAssetAndPoi(page)
	const row = page.getByTestId('asset-row').filter({ hasText: assetName })
	const sheet = page.getByTestId('asset-sheet')

	// From the list: « … », then « Voir la fiche », first entry.
	await row.hover()
	await row.getByRole('button', { name: `Actions du moyen ${assetName}` }).click()
	await expect(page.getByRole('menuitem').first()).toHaveText('Voir la fiche')
	await page.getByRole('menuitem', { name: 'Voir la fiche' }).click()
	await expect(sheet).toBeVisible()
	await expect(sheet.getByRole('heading', { name: assetName })).toBeFocused()
	await expect(sheet.getByRole('tab', { name: 'Maintenant' })).toBeVisible()
	await expect(sheet.getByRole('region', { name: 'Position' })).toBeVisible()
	await expect(page).toHaveURL(/[?&]asset=[0-9a-f-]{36}/)

	// The address opens the same sheet (a new page stands in for another browser).
	const address = page.url()
	const other = await page.context().newPage()
	await other.goto(address)
	await expect(
		other.getByTestId('asset-sheet').getByRole('heading', { name: assetName }),
	).toBeVisible()
	await other.close()

	// A status changed from the sheet shows at once, with the time its Pause began.
	await sheet.getByRole('button', { name: /^Statut : / }).click()
	await page.getByRole('menuitem', { name: 'Indisponible' }).click()
	await expect(sheet.getByText(/^En pause depuis \d{2}:\d{2}$/)).toBeVisible()

	// « ← Pilotage » returns to the list, focus on the Moyen's « … ».
	await sheet.getByRole('button', { name: 'Pilotage' }).click()
	await expect(sheet).toBeHidden()
	await expect(row).toBeVisible()
	await expect(page).not.toHaveURL(/[?&]asset=/)

	// From the map: right-click, « Voir la fiche » first; the back button closes it.
	await assetMarkerNamed(page, assetName).click({ button: 'right' })
	const menu = page.getByTestId('asset-context-menu')
	await expect(menu.getByRole('button').first()).toHaveText('Voir la fiche')
	await menu.getByRole('button', { name: 'Voir la fiche' }).click()
	await expect(sheet.getByRole('heading', { name: assetName })).toBeVisible()
	await page.goBack()
	await expect(sheet).toBeHidden()
	await expect(row).toBeVisible()
})
