import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { type Locator, type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser, pinMapViewport } from './test-helpers'

// « Icône » selon un attribut texte: three types give three
// icons, on the map (read back from MapLibre) and in the tree; a value without
// an icon keeps the simple square. The capture puts a Calque point next to a
// POI of the same icon.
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
const FIXTURE = path.join(__dirname, 'fixtures/sites-type.geojson')
const LAYER = 'sites-type'

function hasGdal(): boolean {
	try {
		execFileSync('ogrinfo', ['--version'], { stdio: 'ignore' })
		return true
	} catch {
		return false
	}
}

type MapHandle = {
	getLayer: (id: string) => unknown
	hasImage: (id: string) => boolean
	queryRenderedFeatures: (options: { layers: string[] }) => {
		properties: Record<string, unknown>
	}[]
}

// Name → the icon drawn over its disc, for the points that have one.
function drawnIcons(page: Page): Promise<Record<string, { icon: string; drawn: boolean }>> {
	return page.evaluate(() => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & { __maplibre?: MapHandle })
			| null
		const map = container?.__maplibre
		if (!map) return {}
		const layers = ['layer-objects-icon', 'layer-objects-icon-focus'].filter((id) =>
			map.getLayer(id),
		)
		const icons: Record<string, { icon: string; drawn: boolean }> = {}
		for (const { properties: p } of map.queryRenderedFeatures({ layers })) {
			const icon = String(p.icon)
			icons[String(p.name)] = { icon, drawn: map.hasImage(`layer-icon-${icon}`) }
		}
		return icons
	})
}

// `label` is the icon's name in the picker, which its search finds.
async function chooseIcon(page: Page, classes: Locator, value: string, label: string) {
	await classes.getByRole('button', { name: `Changer l'icône de « ${value} »` }).click()
	await page.getByLabel('Rechercher une icône').fill(label)
	await page.getByRole('button', { name: label, exact: true }).click()
	await expect(page.getByLabel('Rechercher une icône')).toBeHidden()
}

test('three types give three icons on the map and in the tree', async ({ page }) => {
	test.skip(!hasGdal(), 'the server reads sources with GDAL (ogrinfo not found)')
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Icône Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Icône Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)

	// A POI with the Flag icon at the center, for the capture.
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	const trigger = page.getByRole('button', { name: 'Point', exact: true })
	await expect(trigger).toBeEnabled({ timeout: 45_000 })
	await trigger.click()
	await page.getByRole('menuitem', { name: 'Poste de commandement' }).click()
	await page.getByRole('dialog').getByLabel('Nom').fill('PC POI')
	await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByTestId('poi-marker').filter({ hasText: 'PC POI' })).toBeVisible()

	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()
	await page.getByRole('button', { name: 'Importer un fichier' }).click()
	await page.getByTestId('layer-import-file').setInputFiles(FIXTURE)
	await expect(page.getByTestId('import-summary')).toContainText('5')
	await page.getByRole('button', { name: 'Continuer' }).click()
	await page.getByRole('button', { name: 'Importer 5 objets' }).click()
	await expect(page.getByTestId('layer-import-wizard')).toBeHidden()

	const panel = page.getByTestId('layers-panel')
	await panel.getByRole('button', { name: `Actions pour « ${LAYER} »` }).click()
	await page.getByRole('menuitem', { name: 'Réglages et style' }).click()
	const setting = page.getByTestId('layer-icon-setting')
	await setting.getByRole('button', { name: 'Selon un attribut' }).click()
	await setting.getByRole('combobox').selectOption('type')
	const classes = setting.getByTestId('layer-icon-classes')
	await chooseIcon(page, classes, 'hôpital', 'Hôpital')
	await chooseIcon(page, classes, 'parking', 'Parking')
	await chooseIcon(page, classes, 'restaurant', 'Couverts')
	await chooseIcon(page, classes, 'poste', 'Drapeau')
	await page.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByTestId('layer-settings')).toBeHidden()

	await expect.poll(async () => Object.keys(await drawnIcons(page)).length).toBe(4)
	const icons = await drawnIcons(page)
	expect(icons['CHU Nord']).toEqual({ icon: 'Hospital', drawn: true })
	expect(icons['Parking Vernes']).toEqual({ icon: 'ParkingCircle', drawn: true })
	expect(icons['Chez Paul']).toEqual({ icon: 'Utensils', drawn: true })
	// « gare » has no icon: the simple square.
	expect(icons['Gare Est']).toBeUndefined()

	// The same icons on the tree rows.
	await panel.getByRole('button', { name: `Déplier « ${LAYER} »` }).click()
	const rowIcon = (name: string) =>
		panel.getByRole('button', { name, exact: true }).locator('[data-icon]')
	await expect(rowIcon('CHU Nord')).toHaveAttribute('data-icon', 'Hospital')
	await expect(rowIcon('Parking Vernes')).toHaveAttribute('data-icon', 'ParkingCircle')
	await expect(rowIcon('Chez Paul')).toHaveAttribute('data-icon', 'Utensils')
	await expect(rowIcon('Gare Est')).toHaveCount(0)

	// A Calque point and a POI with the same icon side by side.
	await page.mouse.move(700, 500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-icone-calque-poi.png') })
})
