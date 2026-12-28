import path from 'node:path'
import { expect, test } from '@playwright/test'

import { clickAt, enterOperation } from './layer-drawing-helpers'

// Drawing on a Calque, the sheet of an Objet, and its conversion.
// Captures are compared by hand against docs/design-refs/1514-calques-cartographie/
// renders/02-dessin.png and 03-fiche-objet.png before the PR (see the PR body).
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'1514-calques-cartographie',
	'impl',
)

// The labels asserted below are the French ones.
test.use({ locale: 'fr-FR' })

test('draw a polygon, rename it, convert it to a Zone', async ({ page }) => {
	await enterOperation(page)

	await page.getByRole('button', { name: 'Polygone' }).click()
	await expect(page.getByTestId('layer-draw-banner')).toContainText('Nouveau polygone')
	await expect(page.getByTestId('layer-draw-hint')).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '02-dessin.png') })

	await clickAt(page, 400, 300)
	await clickAt(page, 560, 300)
	await clickAt(page, 560, 420)
	// The hint counts the vertices placed so far, and gives the area from three.
	await expect(page.getByTestId('layer-draw-hint')).toContainText('3 sommets')
	await expect(page.getByTestId('layer-draw-hint')).toContainText('≈')
	await clickAt(page, 400, 420)
	await page.keyboard.press('Enter')

	// The new Objet is selected and its sheet opens, in a « Sans titre » Calque.
	const sheet = page.getByTestId('layer-feature-sheet')
	await expect(sheet).toBeVisible({ timeout: 20_000 })
	await expect(sheet).toContainText('Sans titre')

	await sheet.getByLabel('Nom').fill('Secteur Vernes ouest')
	await sheet.getByLabel('Description').click()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '03-fiche-objet.png') })

	await sheet.getByRole('button', { name: 'Ajouter un attribut' }).click()
	await sheet.getByLabel("Nom de l'attribut").fill('responsable')
	await sheet.getByLabel("Valeur de l'attribut").fill('Équipe Vernes')
	await sheet.getByLabel('Description').click()

	await sheet.getByRole('button', { name: 'Convertir en Zone' }).click()
	const dialog = page.getByRole('dialog')
	await expect(dialog).toContainText('On ne peut pas annuler')
	await dialog.getByRole('button', { name: 'Convertir' }).click()

	// The Objet is gone from the tree; the sheet closed and the Zone exists.
	await expect(sheet).toBeHidden()
	await expect(page.getByText('Zone créée.')).toBeVisible()
	await expect(page.getByTestId('layers-panel')).not.toContainText('Secteur Vernes ouest')
})

test('a self-crossing polygon is refused with a clear message', async ({ page }) => {
	await enterOperation(page)

	await page.getByRole('button', { name: 'Polygone' }).click()
	// A bowtie: the two diagonals cross.
	await clickAt(page, 400, 300)
	await clickAt(page, 560, 420)
	await clickAt(page, 560, 300)
	await clickAt(page, 400, 420)
	await page.keyboard.press('Enter')

	await expect(page.getByText('Ce polygone se croise lui-même', { exact: false })).toBeVisible()
	await expect(page.getByTestId('layer-feature-sheet')).toBeHidden()
})

test('draw a line, edit its shape, then delete it; a line cannot be converted', async ({
	page,
}) => {
	await enterOperation(page)

	await page.getByRole('button', { name: 'Ligne' }).click()
	await clickAt(page, 400, 300)
	await clickAt(page, 520, 380)
	await clickAt(page, 640, 300)
	await page.keyboard.press('Enter')

	const sheet = page.getByTestId('layer-feature-sheet')
	await expect(sheet).toBeVisible({ timeout: 20_000 })
	await expect(sheet).toContainText('Ligne')
	await expect(sheet.getByRole('button', { name: /Convertir/ })).toHaveCount(0)

	// Shape edit: the confirm bar appears, Confirmer saves.
	await sheet.getByRole('button', { name: 'Modifier la forme' }).click()
	await expect(page.getByRole('button', { name: 'Confirmer' })).toBeVisible()
	await page.getByRole('button', { name: 'Confirmer' }).click()
	await expect(page.getByRole('button', { name: 'Confirmer' })).toBeHidden()

	await sheet.getByRole('button', { name: 'Supprimer' }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
	await expect(sheet).toBeHidden()
})
