import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser, pinMapViewport } from './test-helpers'

// Planche v3-paliers — « Couleur » selon un attribut nombre:
// steps of equal count on a ramp, a bound moved by hand, read back from MapLibre.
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
const FIXTURE = path.join(__dirname, 'fixtures/secteurs-nids.geojson')
const LAYER = 'secteurs-nids'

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

// Name → color of every polygon drawn, whichever side of the settings' veil.
function mapColors(page: Page): Promise<Record<string, string>> {
	return page.evaluate(() => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & { __maplibre?: MapHandle })
			| null
		const map = container?.__maplibre
		if (!map) return {}
		const layers = ['layer-objects-fill', 'layer-objects-fill-focus'].filter((id) =>
			map.getLayer(id),
		)
		const colors: Record<string, string> = {}
		for (const hit of map.queryRenderedFeatures({ layers })) {
			colors[String(hit.properties.name)] = String(hit.properties.color)
		}
		return colors
	})
}

test('color by steps of a number attribute, bounds editable', async ({ page }) => {
	test.skip(!hasGdal(), 'the server reads sources with GDAL (ogrinfo not found)')
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Paliers Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Paliers Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()

	await page.getByRole('button', { name: 'Importer un fichier' }).click()
	await page.getByTestId('layer-import-file').setInputFiles(FIXTURE)
	await expect(page.getByTestId('import-summary')).toContainText('12')
	await page.getByRole('button', { name: 'Continuer' }).click()
	await page.getByRole('button', { name: 'Importer 12 objets' }).click()
	await expect(page.getByTestId('layer-import-wizard')).toBeHidden()

	const panel = page.getByTestId('layers-panel')
	await panel.getByRole('button', { name: `Actions pour « ${LAYER} »` }).click()
	await page.getByRole('menuitem', { name: 'Réglages et style' }).click()
	const color = page.getByTestId('layer-color-setting')
	await color.getByRole('button', { name: 'Selon un attribut' }).click()
	await color.getByRole('combobox').first().selectOption('nids_2025')
	const steps = page.getByTestId('layer-color-steps').getByRole('listitem')
	await expect(steps).toHaveCount(6)
	await expect(steps.last()).toContainText('Sans valeur')

	// 11 values in five steps of equal count (2, 2, 2, 2, 3), plus « Sans valeur ».
	await expect
		.poll(async () => new Set(Object.values(await mapColors(page))).size, { timeout: 20_000 })
		.toBe(6)
	await page.mouse.move(700, 500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-paliers.png') })

	// Moving the first upper bound up to 30 puts 3, 8, 14 and 21 in the first step.
	const before = await mapColors(page)
	const bound = color.getByRole('textbox').first()
	await bound.fill('30')
	await bound.press('Enter')
	await expect(steps.first()).toHaveText(/4$/)
	await expect.poll(async () => (await mapColors(page))['Secteur 4']).toBe(before['Secteur 1'])

	await page.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByTestId('layer-settings')).toBeHidden()
	const saved = await mapColors(page)
	expect(saved['Secteur 4']).toBe(saved['Secteur 1'])
	expect(saved['Secteur 11']).not.toBe(saved['Secteur 1'])
	for (const value of Object.values(saved)) expect(value).not.toBe('#dc2626')
})
