import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser, pinMapViewport } from './test-helpers'

// (planche v3-legende) — the color and the icon by the same
// text attribute give one legend under the unfolded Calque, in the Calques tab
// and in the map's window. The capture goes next to the mockup.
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
const FIXTURE = path.join(__dirname, 'fixtures/points-eau-types.geojson')
const LAYER = 'points-eau-types'

function hasGdal(): boolean {
	try {
		execFileSync('ogrinfo', ['--version'], { stdio: 'ignore' })
		return true
	} catch {
		return false
	}
}

test('one legend for the color and icon classes, under the unfolded Calque', async ({ page }) => {
	test.skip(!hasGdal(), 'the server reads sources with GDAL (ogrinfo not found)')
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Légende Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Légende Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()

	await page.getByRole('button', { name: 'Importer un fichier' }).click()
	await page.getByTestId('layer-import-file').setInputFiles(FIXTURE)
	await expect(page.getByTestId('import-summary')).toContainText('4')
	await page.getByRole('button', { name: 'Continuer' }).click()
	await page.getByRole('button', { name: 'Importer 4 objets' }).click()
	await expect(page.getByTestId('layer-import-wizard')).toBeHidden()

	const panel = page.getByTestId('layers-panel')
	await panel.getByRole('button', { name: `Actions pour « ${LAYER} »` }).click()
	await page.getByRole('menuitem', { name: 'Réglages et style' }).click()
	const color = page.getByTestId('layer-color-setting')
	await color.getByRole('button', { name: 'Selon un attribut' }).click()
	await color.getByRole('combobox').selectOption('type')
	const icon = page.getByTestId('layer-icon-setting')
	await icon.getByRole('button', { name: 'Selon un attribut' }).click()
	await icon.getByRole('combobox').selectOption('type')
	await page
		.getByTestId('layer-icon-classes')
		.getByRole('button', { name: "Changer l'icône de « Citerne »" })
		.click()
	await page.getByLabel('Rechercher une icône').fill('Goutte')
	await page.getByRole('button', { name: 'Goutte', exact: true }).click()
	await page.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByTestId('layer-settings')).toBeHidden()

	const legend = panel.getByRole('region', { name: `Légende de « ${LAYER} »` })
	const expand = panel.getByRole('button', { name: `Déplier « ${LAYER} »` })
	if (await expand.isVisible()) await expand.click()
	// One list, the icon on its value; no « Autres » nor « Sans valeur »: no Objet falls there.
	await expect(legend.getByRole('listitem')).toHaveText(['Citerne', 'Poteau', 'Bassin'])
	await expect(legend.getByRole('listitem').first().locator('[data-icon]')).toHaveAttribute(
		'data-icon',
		'Droplet',
	)
	await page.mouse.move(700, 500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-legende.png') })

	await panel.getByRole('button', { name: `Replier « ${LAYER} »` }).click()
	await expect(legend).toBeHidden()
})
