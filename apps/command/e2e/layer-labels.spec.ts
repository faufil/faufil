import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { clickAt } from './layer-drawing-helpers'
import { createOrgAndEnter, loginAsNewUser, pinMapViewport } from './test-helpers'

// « Étiquette » on a Calque: the text of each Objet shows
// on the map, after a reload and on another workstation. The map is a canvas,
// so the labels are read from MapLibre (exposed on its container in dev builds).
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

function renderedLabels(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & {
					__maplibre?: {
						getLayer: (id: string) => unknown
						queryRenderedFeatures: (options: { layers: string[] }) => {
							properties: Record<string, unknown>
						}[]
					}
			  })
			| null
		const map = container?.__maplibre
		if (!map?.getLayer('layer-objects-label')) return []
		return map
			.queryRenderedFeatures({ layers: ['layer-objects-label'] })
			.map((feature) => String(feature.properties.label))
			.sort()
	})
}

async function nameNewPoint(page: Page, x: number, y: number, name: string) {
	await clickAt(page, x, y)
	const sheet = page.getByTestId('layer-feature-sheet')
	await expect(sheet).toBeVisible({ timeout: 20_000 })
	await sheet.getByLabel('Nom').fill(name)
	await sheet.getByLabel('Description').click()
	await sheet.getByRole('button', { name: 'Calques' }).first().click()
	await expect(sheet).toBeHidden()
}

test('a label set on a Calque shows on the map, after reload and on another workstation', async ({
	page,
	browser,
}) => {
	const { email, password } = await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Label Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Label Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()

	const panel = page.getByTestId('layers-panel')
	const layerMenu = panel.getByRole('button', { name: 'Actions pour « Sans titre »' })
	await page
		.getByTestId('layer-draw-toolbar')
		.getByRole('button', { name: 'Point', exact: true })
		.click()
	await nameNewPoint(page, 400, 300, 'Bassin Nord')
	// The second one in the same Calque, from its menu.
	await layerMenu.click()
	await page.getByRole('menuitem', { name: 'Dessiner' }).click()
	await page.getByRole('menuitem', { name: 'Point' }).click()
	await nameNewPoint(page, 560, 420, 'Citerne Est')
	// No rule yet: no label.
	expect(await renderedLabels(page)).toEqual([])

	await layerMenu.click()
	await page.getByRole('menuitem', { name: 'Réglages et style' }).click()
	const setting = page.getByTestId('layer-label-setting')
	await setting.getByRole('button', { name: 'Attribut' }).click()
	await expect(setting.getByRole('combobox', { name: 'Étiquette' })).toHaveValue('name:')
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-etiquette-reglage.png') })
	await page.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByTestId('layer-settings')).toBeHidden()

	const both = ['Bassin Nord', 'Citerne Est']
	await expect.poll(() => renderedLabels(page), { timeout: 20_000 }).toEqual(both)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-etiquette.png') })

	await page.reload()
	await pinMapViewport(page)
	await expect.poll(() => renderedLabels(page), { timeout: 20_000 }).toEqual(both)
	// A point drawn by MapLibre is still selected by a click: its sheet opens.
	await clickAt(page, 400, 300)
	await expect(page.getByTestId('layer-feature-sheet').getByLabel('Nom')).toHaveValue('Bassin Nord')

	// Another workstation: a fresh browser on the first page's account and Operation.
	const other = await browser.newContext({ locale: 'fr-FR' })
	const otherPage = await other.newPage()
	// That workstation uses a raster basemap: the labels need the glyphs given to it.
	await other.addInitScript(() => window.localStorage.setItem('faufil-map-style', 'ign-ortho'))
	await otherPage.goto('/login')
	await otherPage.getByLabel('Email').fill(email)
	await otherPage.getByRole('textbox', { name: 'Mot de passe' }).fill(password)
	await otherPage.getByRole('button', { name: 'Se connecter' }).click()
	await otherPage.waitForURL((url) => !url.pathname.startsWith('/login'))
	await otherPage.goto(page.url())
	await pinMapViewport(otherPage)
	await expect.poll(() => renderedLabels(otherPage), { timeout: 20_000 }).toEqual(both)
	await otherPage.waitForTimeout(1500)
	await otherPage.screenshot({ path: path.join(CAPTURE_DIR, 'v3-etiquette-raster.png') })
	await other.close()
})
