import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'

import { clickAt, enterOperation } from './layer-drawing-helpers'

// « Exporter en GeoJSON » from a Calque's menu: the dialog (maquette 12,
// captured next to it) and the file the browser saves.

test.use({ locale: 'fr-FR' })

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

test('export a Calque and its sub-Calque as GeoJSON', async ({ page }) => {
	await enterOperation(page)
	const panel = page.getByTestId('layers-panel')
	const sheet = page.getByTestId('layer-feature-sheet')

	// A first polygon creates « Sans titre »; a line goes into a sub-Calque of it.
	await page.getByRole('button', { name: 'Polygone' }).click()
	await clickAt(page, 400, 300)
	await clickAt(page, 560, 300)
	await clickAt(page, 560, 420)
	await page.keyboard.press('Enter')
	await expect(sheet).toBeVisible({ timeout: 20_000 })
	await sheet.getByRole('button', { name: 'Calques' }).click()

	await panel.getByRole('button', { name: 'Actions pour « Sans titre »' }).click()
	await page.getByRole('menuitem', { name: 'Nouveau sous-calque' }).click()
	await panel.getByRole('button', { name: 'Actions pour « Nouveau sous-calque »' }).click()
	await page.getByRole('menuitem', { name: 'Dessiner' }).click()
	await page.getByRole('menuitem', { name: 'Ligne' }).click()
	await clickAt(page, 420, 460)
	await clickAt(page, 640, 380)
	await page.keyboard.press('Enter')
	await expect(sheet).toBeVisible({ timeout: 20_000 })
	await sheet.getByRole('button', { name: 'Calques' }).click()

	await panel.getByRole('button', { name: 'Actions pour « Sans titre »' }).click()
	await page.getByRole('menuitem', { name: 'Exporter en GeoJSON' }).click()
	const dialog = page.getByRole('dialog', { name: 'Exporter « Sans titre »' })
	await expect(dialog).toContainText('1 polygone, 1 ligne')
	await expect(dialog.getByLabel('Nom du fichier')).toHaveValue(
		/^sans-titre-\d{4}-\d{2}-\d{2}\.geojson$/,
	)
	await expect(page.getByRole('menu')).toBeHidden()
	await dialog.evaluate((el) =>
		// A cancelled animation rejects `finished`; it is over all the same.
		Promise.allSettled(el.getAnimations({ subtree: true }).map((animation) => animation.finished)),
	)
	await page.screenshot({ path: path.join(CAPTURE_DIR, '12-export.png') })

	const downloading = page.waitForEvent('download')
	await dialog.getByRole('button', { name: 'Exporter' }).click()
	const download = await downloading
	expect(download.suggestedFilename()).toMatch(/^sans-titre-.*\.geojson$/)
	const geojson = JSON.parse(await readFile((await download.path()) as string, 'utf8'))
	expect(geojson.type).toBe('FeatureCollection')
	expect(
		geojson.features.map((f: { properties: Record<string, string> }) => f.properties.faufil_calque),
	).toEqual(['Sans titre', 'Sans titre / Nouveau sous-calque'])
	await expect(dialog).toBeHidden()
})
