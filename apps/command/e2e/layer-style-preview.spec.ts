import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { clickAt } from './layer-drawing-helpers'
import { createOrgAndEnter, loginAsNewUser, pinMapViewport } from './test-helpers'

// The settings of a Calque preview its style on the map
// before « Enregistrer », dim the rest of the map, and « Annuler » undoes both.
// The map is a canvas: style and veil are read from MapLibre (dev builds only).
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

type MapHandle = {
	getLayer: (id: string) => unknown
	getLayoutProperty: (id: string, name: string) => unknown
	queryRenderedFeatures: (options: { layers: string[] }) => {
		properties: Record<string, unknown>
	}[]
}

function veilVisibility(page: Page): Promise<unknown> {
	return page.evaluate(() => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & { __maplibre?: MapHandle })
			| null
		const map = container?.__maplibre
		return map?.getLayer('calque-focus-veil')
			? map.getLayoutProperty('calque-focus-veil', 'visibility')
			: null
	})
}

// The color of the one Objet, whichever side of the veil it is drawn on.
function pointColor(page: Page): Promise<string | null> {
	return page.evaluate(() => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & { __maplibre?: MapHandle })
			| null
		const map = container?.__maplibre
		if (!map) return null
		const layers = ['layer-objects-point', 'layer-objects-point-focus'].filter((id) =>
			map.getLayer(id),
		)
		const hit = map.queryRenderedFeatures({ layers })[0]
		return hit ? String(hit.properties.color) : null
	})
}

async function openSettings(page: Page) {
	const panel = page.getByTestId('layers-panel')
	await panel.getByRole('button', { name: 'Actions pour « Sans titre »' }).click()
	await page.getByRole('menuitem', { name: 'Réglages et style' }).click()
	await expect(page.getByTestId('layer-settings')).toBeVisible()
}

test('a Calque previews its style before saving and dims the rest of the map', async ({ page }) => {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Preview Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Preview Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()

	await page
		.getByTestId('layer-draw-toolbar')
		.getByRole('button', { name: 'Point', exact: true })
		.click()
	await clickAt(page, 400, 300)
	const sheet = page.getByTestId('layer-feature-sheet')
	await expect(sheet).toBeVisible({ timeout: 20_000 })
	await sheet.getByRole('button', { name: 'Calques' }).first().click()
	await expect(sheet).toBeHidden()

	await expect.poll(() => pointColor(page), { timeout: 20_000 }).not.toBeNull()
	const saved = await pointColor(page)
	expect(saved).not.toBe('#9a5b0f')
	expect(await veilVisibility(page)).toBe('none')
	await page.mouse.move(700, 500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-apercu-fond-clair-avant.png') })

	await openSettings(page)
	await expect.poll(() => veilVisibility(page)).toBe('visible')
	await page.getByRole('button', { name: 'Couleur ocre' }).click()
	await expect.poll(() => pointColor(page)).toBe('#9a5b0f')
	await page.mouse.move(700, 500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-apercu-fond-clair.png') })

	await page.getByRole('button', { name: 'Annuler' }).click()
	await expect(page.getByTestId('layer-settings')).toBeHidden()
	await expect.poll(() => pointColor(page)).toBe(saved)
	await expect.poll(() => veilVisibility(page)).toBe('none')

	// Same session on the satellite basemap.
	await page.evaluate(() => window.localStorage.setItem('faufil-map-style', 'satellite'))
	await page.reload()
	await pinMapViewport(page)
	await expect.poll(() => pointColor(page), { timeout: 20_000 }).toBe(saved)
	await page.mouse.move(700, 500)
	await page.waitForTimeout(1500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-apercu-satellite-avant.png') })
	await openSettings(page)
	await page.getByRole('button', { name: 'Couleur ocre' }).click()
	await expect.poll(() => pointColor(page)).toBe('#9a5b0f')
	await expect.poll(() => veilVisibility(page)).toBe('visible')
	await page.mouse.move(700, 500)
	await page.waitForTimeout(1500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-apercu-satellite.png') })
})
