import { type Page, expect, test } from '@playwright/test'

import { assetMarkerNamed } from './asset-row-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser, mapCanvasPoint, pinMapViewport } from './test-helpers'

// Org → operation only — default AssetType/AssetStatus/PoiType templates are seeded
// automatically on Organization creation (see organization.ts's
// DEFAULT_POI_TYPE_TEMPLATES and its Asset Type equivalent), so no explicit team/type
// setup is needed for the blank-map menu's create actions to be available.
async function setUpOperation(page: Page) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Map Ctx Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Map Ctx Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	// Land on Coordination (default tab), whose map fills the right-hand pane either way.
	await page.getByRole('link', { name: /^Pilotage$/ }).click()
	// These tests assert that a marker lands on the pixel that was clicked, which
	// is only true if the camera holds still. Creating the first POI/Moyen in a fresh
	// Operation otherwise triggers the auto-framing and re-centres the map on it.
	await pinMapViewport(page)
}

// The blank-map menu's 'contextmenu' listener only attaches once maplibre-gl's own
// 'load' event fires (tile fetch + style parse) — right-clicking a beat too early
// (right after the canvas first paints, before that event) silently falls through to
// no menu at all. Retries the right-click itself as well as the assertion after it,
// until one lands post-load.
async function openBlankMapMenu(page: Page, x: number, y: number) {
	const menu = page.getByTestId('map-context-menu')
	await expect(async () => {
		await page.mouse.click(x, y, { button: 'right' })
		await expect(menu).toBeVisible({ timeout: 300 })
	}).toPass({ timeout: 10_000 })
	return menu
}

test('clic droit sur la carte vide : menu Créer un moyen / Créer un POI ici', async ({ page }) => {
	await setUpOperation(page)
	// 40px in lands on the style-switcher control, not the canvas; 60 clears it.
	// `mapCanvasPoint` asserts that rather than trusting it.
	const point = await mapCanvasPoint(page, 60, 60)

	const menu = page.getByTestId('map-context-menu')
	await expect(menu).toBeHidden()
	await openBlankMapMenu(page, point.x, point.y)
	await expect(menu.getByRole('button', { name: 'Créer un moyen ici' })).toBeVisible()
	await expect(menu.getByRole('button', { name: 'Créer un POI ici' })).toBeVisible()

	// Dismisses on outside click and on Escape, same convention as the other map menus.
	await page.getByRole('heading', { level: 1 }).click()
	await expect(menu).toBeHidden()
	await page.mouse.click(point.x, point.y, { button: 'right' })
	await expect(menu).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(menu).toBeHidden()
})

test('Créer un POI ici pose un POI au point cliqué et ouvre l’édition', async ({ page }) => {
	await setUpOperation(page)
	const mapContainer = page.locator('.maplibregl-map')
	const box = await mapContainer.boundingBox()
	if (!box) throw new Error('map not measurable')
	const clickX = box.x + 60
	const clickY = box.y + 60

	const menu = await openBlankMapMenu(page, clickX, clickY)
	await menu.getByRole('button', { name: 'Créer un POI ici' }).click()

	// Edit dialog opens immediately on the fresh POI, prefilled with its default name.
	const editDialog = page.getByRole('dialog')
	await expect(editDialog.getByLabel('Nom')).toHaveValue('Nouveau point')
	await editDialog.getByRole('button', { name: 'Enregistrer' }).click()

	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: 'Nouveau point' })
	await expect(poiMarker).toBeVisible()
	const markerBox = await poiMarker.boundingBox()
	if (!markerBox) throw new Error('marker not measurable')
	expect(Math.abs(markerBox.x + markerBox.width / 2 - clickX)).toBeLessThan(20)
	expect(Math.abs(markerBox.y + markerBox.height / 2 - clickY)).toBeLessThan(20)
})

test('Créer un moyen ici pose un moyen au point cliqué et ouvre l’édition', async ({ page }) => {
	await setUpOperation(page)
	const mapContainer = page.locator('.maplibregl-map')
	const box = await mapContainer.boundingBox()
	if (!box) throw new Error('map not measurable')
	const clickX = box.x + 60
	const clickY = box.y + 60

	const menu = await openBlankMapMenu(page, clickX, clickY)
	await menu.getByRole('button', { name: 'Créer un moyen ici' }).click()

	const editDialog = page.getByRole('dialog')
	await expect(editDialog.getByLabel('Nom')).toHaveValue('Nouveau moyen')
	await editDialog.getByRole('button', { name: 'Enregistrer' }).click()

	const assetMarker = assetMarkerNamed(page, 'Nouveau moyen')
	await expect(assetMarker).toBeVisible()
	const markerBox = await assetMarker.boundingBox()
	if (!markerBox) throw new Error('marker not measurable')
	expect(Math.abs(markerBox.x + markerBox.width / 2 - clickX)).toBeLessThan(20)
	expect(Math.abs(markerBox.y + markerBox.height / 2 - clickY)).toBeLessThan(20)
})
