import { type Locator, type Page, expect, test } from '@playwright/test'

import { assetMarkerNamed, clickRowAction } from './asset-row-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import { createAsset, loginAsNewUser, mapCanvasPoint, pinMapViewport } from './test-helpers'

// Org → operation → team → N Moyens placed on the map — no POI: "Aller ici" and its
// Alt+right-click shortcut each pose their own temporary one.
async function setUpOperationWithAssets(page: Page, assetCount: number) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Goto Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Goto Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const teamName = `E2E Goto Team ${crypto.randomUUID()}`
	const assetNames = Array.from(
		{ length: assetCount },
		(_, i) => `E2E Goto Asset ${i} ${crypto.randomUUID()}`,
	)
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	const railNav = page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer une équipe' }).click()
	await page.getByLabel('Nom').fill(teamName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une équipe' }).click()
	await expect(page.getByText(teamName)).toBeVisible()

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	for (const assetName of assetNames) {
		await createAsset(page, assetName)
	}

	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	await pinMapViewport(page)

	const assetMarkers = []
	for (const assetName of assetNames) {
		const assetRow = page.locator('[data-testid="asset-row"]').filter({ hasText: assetName })
		await clickRowAction(assetRow, 'Placer sur la carte')
		const assetMarker = assetMarkerNamed(page, assetName)
		await expect(assetMarker).toBeVisible()
		assetMarkers.push(assetMarker)
	}

	return { assetNames, assetMarkers }
}

// Same retry-until-mounted precedent as map-blank-context-menu.spec.ts's own helper —
// the blank-map 'contextmenu' listener only attaches once maplibre-gl's 'load' fires.
async function openBlankMapMenu(page: Page, x: number, y: number) {
	const menu = page.getByTestId('map-context-menu')
	await expect(async () => {
		await page.mouse.click(x, y, { button: 'right' })
		await expect(menu).toBeVisible({ timeout: 300 })
	}).toPass({ timeout: 10_000 })
	return menu
}

// Alt + right-click, retried the same way until `outcome` shows: before maplibre-gl's
// 'load', the click reaches no listener and nothing happens.
async function altRightClickUntil(page: Page, x: number, y: number, outcome: Locator) {
	await expect(async () => {
		await page.keyboard.down('Alt')
		await page.mouse.click(x, y, { button: 'right' })
		await page.keyboard.up('Alt')
		// Long enough for a dispatch's POI to show, so it is never posed twice.
		await expect(outcome).toBeVisible({ timeout: 2_000 })
	}).toPass({ timeout: 10_000 })
}

test('carte vide, sans sélection : pas de « Aller ici »', async ({ page }) => {
	await setUpOperationWithAssets(page, 1)
	const point = await mapCanvasPoint(page, 200, 200)

	const menu = await openBlankMapMenu(page, point.x, point.y)
	await expect(menu.getByRole('button', { name: 'Aller ici' })).toHaveCount(0)
	await expect(menu.getByRole('button', { name: 'Créer un moyen ici' })).toBeVisible()
	await expect(menu.getByRole('button', { name: 'Créer un POI ici' })).toBeVisible()
})

test('carte vide : « Aller ici » pose un POI Destination et dépêche le Moyen sélectionné', async ({
	page,
}) => {
	const { assetNames, assetMarkers } = await setUpOperationWithAssets(page, 1)
	const point = await mapCanvasPoint(page, 200, 200)

	await assetMarkers[0].click()
	const menu = await openBlankMapMenu(page, point.x, point.y)
	const goHereButton = menu.getByRole('button', { name: 'Aller ici' })
	await expect(goHereButton).toBeVisible()
	await goHereButton.click()
	await expect(menu).toBeHidden()

	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: 'Destination' })
	await expect(poiMarker).toBeVisible()

	// Verify server-side: the POI's "Assigner un Moyen" dialog shows the Moyen checked.
	await poiMarker.click({ button: 'right' })
	await page.getByRole('button', { name: 'Assigner un Moyen' }).click()
	const dialog = page.getByRole('dialog')
	await expect(
		dialog.locator('label', { hasText: assetNames[0] }).locator('input[type="checkbox"]'),
	).toBeChecked()
	await page.keyboard.press('Escape')

	// The selection was cleared by the dispatch.
	await assetMarkers[0].click({ button: 'right' })
	await expect(page.getByTestId('asset-context-menu')).toBeVisible()
	await page.keyboard.press('Escape')
})

test('Alt + clic droit sur la carte vide avec une sélection dépêche sans ouvrir de menu', async ({
	page,
}) => {
	const { assetMarkers } = await setUpOperationWithAssets(page, 1)
	const point = await mapCanvasPoint(page, 200, 200)
	const menu = page.getByTestId('map-context-menu')

	await assetMarkers[0].click()
	const destination = page.getByTestId('poi-marker').filter({ hasText: 'Destination' })
	await altRightClickUntil(page, point.x, point.y, destination)

	await expect(menu).toBeHidden()
	await expect(destination).toHaveCount(1)
})

test('Alt + clic droit sur la carte vide sans sélection : menu ordinaire, rien de créé', async ({
	page,
}) => {
	await setUpOperationWithAssets(page, 1)
	const point = await mapCanvasPoint(page, 200, 200)
	const menu = page.getByTestId('map-context-menu')

	await altRightClickUntil(page, point.x, point.y, menu)
	await expect(page.getByTestId('poi-marker').filter({ hasText: 'Destination' })).toHaveCount(0)
})

test('deux Moyens sélectionnés → Aller ici → un seul POI, une dépêche par Moyen, disparaît une fois les deux closes', async ({
	page,
}) => {
	const { assetNames, assetMarkers } = await setUpOperationWithAssets(page, 2)
	const point = await mapCanvasPoint(page, 200, 200)

	await assetMarkers[0].click()
	await assetMarkers[1].click()
	const menu = await openBlankMapMenu(page, point.x, point.y)
	await menu.getByRole('button', { name: 'Aller ici' }).click()
	await expect(menu).toBeHidden()

	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: 'Destination' })
	await expect(poiMarker).toBeVisible()
	await expect(poiMarker).toHaveCount(1)

	// The panel carries the "Temporaire" badge.
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await expect(page.getByText('Temporaire')).toBeVisible()
	await page.getByRole('link', { name: /^Pilotage$/ }).click()

	// Both Moyens are actually dispatched to it.
	await poiMarker.click({ button: 'right' })
	await page.getByRole('button', { name: 'Assigner un Moyen' }).click()
	const dialog = page.getByRole('dialog')
	const checkbox0 = dialog
		.locator('label', { hasText: assetNames[0] })
		.locator('input[type="checkbox"]')
	const checkbox1 = dialog
		.locator('label', { hasText: assetNames[1] })
		.locator('input[type="checkbox"]')
	await expect(checkbox0).toBeChecked()
	await expect(checkbox1).toBeChecked()

	// Close both dispatches. The box follows the server, so it clears once the unassign lands.
	await checkbox0.click()
	await expect(checkbox0).not.toBeChecked()
	await checkbox1.click()
	await expect(checkbox1).not.toBeChecked()
	await page.keyboard.press('Escape')

	// Never deleted, just hidden: gone from the map and the panel, no page reload.
	await expect(poiMarker).toBeHidden()
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await expect(page.getByText('Destination')).toHaveCount(0)
})
