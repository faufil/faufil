import { expect, test } from '@playwright/test'

import { setUpOperationWithTwoPlacedAssets } from './selection-bar-helpers'

// French selectors: pin the browser's locale.
test.use({ locale: 'fr-FR' })

const CAPTURES = '../../docs/design-refs/1539-coordination-moyens/impl'

// The grouped actions of the selection bar, against the real API.
test('barre de sélection : statut et équipe pour tous, compte rendu, sélection gardée', async ({
	page,
}) => {
	const { asset1Marker, asset2Marker } = await setUpOperationWithTwoPlacedAssets(page)
	const bar = page.getByTestId('selection-bar')

	await asset1Marker.click()
	await asset2Marker.click()
	await expect(bar).toContainText('2 moyens sélectionnés')

	// No Dépêche yet: « Annuler la destination » counts 0 and is greyed.
	await expect(bar.getByTestId('selection-bar-recall')).toBeDisabled()
	await expect(bar.getByTestId('selection-bar-recall')).toContainText('0')
	await page.screenshot({ path: `${CAPTURES}/2207-barre.png` })

	await bar.getByTestId('selection-bar-status').click()
	await page.getByRole('menuitem', { name: 'Indisponible' }).click()
	await expect(page.getByText('Statut changé pour 2 moyens.')).toBeVisible()
	await page.screenshot({ path: `${CAPTURES}/2207-compte-rendu.png` })
	await expect(page.getByTestId('asset-row').filter({ hasText: 'Indisponible' })).toHaveCount(2)

	// The selection stays, to chain another action.
	await expect(bar).toContainText('2 moyens sélectionnés')
	await bar.getByTestId('selection-bar-more').click()
	await page.getByRole('menuitem', { name: 'Déplacer vers une Équipe' }).hover()
	await expect(page.getByRole('menuitem', { name: 'Sans équipe' })).toBeVisible()
	await page.screenshot({ path: `${CAPTURES}/2207-menu.png` })
	await page.getByRole('menuitem', { name: 'Sans équipe' }).click()
	await expect(page.getByText('Équipe changée pour 2 moyens.')).toBeVisible()

	await bar.getByRole('button', { name: 'Vider la sélection (Échap)' }).click()
	await expect(bar).toBeHidden()
})
