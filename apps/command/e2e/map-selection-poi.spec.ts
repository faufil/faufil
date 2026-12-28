import { expect, test } from '@playwright/test'

import { setUpOperationWithTwoPlacedAssets } from './selection-bar-helpers'
import { clickCreatePoiButton } from './test-helpers'

// French selectors: pin the browser's locale.
test.use({ locale: 'fr-FR' })

test('barre de sélection : Envoyer vers un POI par le sélecteur, puis Échap vide la sélection', async ({
	page,
}) => {
	const { asset1Marker, asset2Marker } = await setUpOperationWithTwoPlacedAssets(page)
	const bar = page.getByTestId('selection-bar')

	// A POI to send to: created through the POI tab, then back on Coordination.
	const poiName = `E2E Sel POI ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await clickCreatePoiButton(page)
	const poiDialog = page.getByRole('dialog')
	await poiDialog.getByLabel('Nom').fill(poiName)
	await poiDialog.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByTestId('poi-marker').filter({ hasText: poiName })).toBeVisible()
	await page.getByRole('link', { name: /^Pilotage$/ }).click()

	await asset1Marker.click()
	await expect(bar).toBeVisible()

	// The picker opens, searches, and picking a POI sends the selection and empties it.
	await bar.getByRole('button', { name: 'Envoyer vers un POI' }).click()
	const picker = page.getByRole('dialog')
	const search = picker.getByRole('searchbox', { name: 'Rechercher un POI ou un moyen' })
	await search.fill('zzz-aucun')
	await expect(picker.getByText('Aucun résultat')).toBeVisible()
	await search.fill(poiName.toUpperCase())
	await picker.getByRole('button', { name: poiName }).click()
	await expect(picker).toBeHidden()
	await expect(bar).toBeHidden()

	// Escape empties the selection too.
	await asset2Marker.click()
	await expect(bar).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(bar).toBeHidden()
})
