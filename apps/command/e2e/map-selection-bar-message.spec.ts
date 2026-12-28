import { expect, test } from '@playwright/test'

import { setUpOperationWithTwoPlacedAssets } from './selection-bar-helpers'

// French selectors: pin the browser's locale.
test.use({ locale: 'fr-FR' })

const CAPTURES = '../../docs/design-refs/1539-coordination-moyens/impl'

// « Message à chacun »: one message in each selected Moyen's thread.
test('barre de sélection : message à chacun, un message par fil', async ({ page }) => {
	const { asset1Marker, asset2Marker, asset1Name, asset2Name } =
		await setUpOperationWithTwoPlacedAssets(page)
	const bar = page.getByTestId('selection-bar')
	await asset1Marker.click()
	await asset2Marker.click()
	await expect(bar).toContainText('2 moyens sélectionnés')

	await bar.getByTestId('selection-bar-more').click()
	await expect(page.getByRole('menuitem', { name: 'Message à chacun' })).toBeVisible()
	await page.screenshot({ path: `${CAPTURES}/2208-menu.png` })
	await page.getByRole('menuitem', { name: 'Message à chacun' }).click()

	const dialog = page.getByRole('dialog', { name: 'Message à 2 moyens' })
	await expect(dialog.getByTestId('group-message-recipients')).toContainText(asset1Name)
	await dialog.getByRole('textbox').fill('Point de situation à 14 h')
	await dialog.getByRole('button', { name: 'Urgent' }).click()
	await expect(dialog.getByRole('button', { name: 'Urgent' })).toHaveAttribute(
		'aria-pressed',
		'true',
	)
	await page.screenshot({ path: `${CAPTURES}/2208-fenetre.png`, animations: 'disabled' })
	await dialog.getByRole('button', { name: 'Envoyer à 2 moyens' }).click()
	await expect(page.getByText('2 messages envoyés.')).toBeVisible()
	await expect(page.getByRole('dialog')).toBeHidden()
	await page.screenshot({ path: `${CAPTURES}/2208-compte-rendu.png` })

	// Each Moyen has the message in its own thread: no shared thread. The thread's name holds
	// the last message, unlike the marker and the « Actions du moyen » menu.
	await page.getByRole('link', { name: /^Messages\b/ }).click()
	for (const name of [asset1Name, asset2Name]) {
		const thread = new RegExp(`${name}.*Vous : Point de situation à 14 h`)
		await expect(page.getByRole('button', { name: thread })).toBeVisible()
	}
})
