import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser, pinMapViewport } from './test-helpers'

// « Couleur » selon un attribut : a Calque whose Objets
// have `type` = Citerne, Poteau or Bassin shows three colors, on the map and in
// the tree. The map is a canvas: colors are read from MapLibre (dev builds only).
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

type MapHandle = {
	getLayer: (id: string) => unknown
	queryRenderedFeatures: (options: { layers: string[] }) => {
		properties: Record<string, unknown>
	}[]
}

// Name → color of every Objet drawn, whichever side of the settings' veil.
function mapColors(page: Page): Promise<Record<string, string>> {
	return page.evaluate(() => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & { __maplibre?: MapHandle })
			| null
		const map = container?.__maplibre
		if (!map) return {}
		const layers = ['layer-objects-point', 'layer-objects-point-focus'].filter((id) =>
			map.getLayer(id),
		)
		const colors: Record<string, string> = {}
		for (const hit of map.queryRenderedFeatures({ layers })) {
			colors[String(hit.properties.name)] = String(hit.properties.color)
		}
		return colors
	})
}

// The color of an Objet's shape in the tree, as the browser renders it.
function treeColor(page: Page, name: string): Promise<string> {
	return page
		.getByTestId('layers-panel')
		.locator('[data-testid^="layer-row-"]')
		.filter({ hasText: name })
		.locator('span[aria-hidden="true"]')
		.first()
		.evaluate((element) => getComputedStyle(element).backgroundColor)
}

test('color by class of a text attribute, on the map and in the tree', async ({ page }) => {
	test.skip(!hasGdal(), 'the server reads sources with GDAL (ogrinfo not found)')
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Classes Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Classes Op ${crypto.randomUUID()}`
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
	await expect(page.getByTestId('layer-color-classes').getByRole('listitem')).toHaveText([
		/^Citerne\s*2$/,
		/^Poteau\s*1$/,
		/^Bassin\s*1$/,
	])
	await page.mouse.move(700, 500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-classes-couleur-reglage.png') })
	await page.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByTestId('layer-settings')).toBeHidden()

	// The assertions read the same snapshot the poll saw: the map can redraw in between, and a
	// second read then catches it half drawn.
	let colors: Record<string, string> = {}
	await expect
		.poll(
			async () => {
				colors = await mapColors(page)
				return Object.keys(colors).length
			},
			{ timeout: 20_000 },
		)
		.toBe(4)
	expect(colors['Citerne Est']).toBe(colors['Citerne Ouest'])
	expect(new Set(Object.values(colors)).size).toBe(3)
	for (const value of Object.values(colors)) expect(['#dc2626', '#2563eb']).not.toContain(value)

	const expand = panel.getByRole('button', { name: `Déplier « ${LAYER} »` })
	if (await expand.isVisible()) await expand.click()
	const inTree = await Promise.all(
		['Citerne Est', 'Poteau Nord', 'Bassin Sud'].map((name) => treeColor(page, name)),
	)
	expect(new Set(inTree).size).toBe(3)
	await page.mouse.move(700, 500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-classes-couleur.png') })
})
