import { type Locator, type Page, expect, test } from '@playwright/test'

import { assetMarkerNamed, clickRowAction } from './asset-row-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import {
	clickCreatePoiButton,
	createAsset,
	dragMarkerAwaitingConfirmation,
	loginAsNewUser,
} from './test-helpers'

// Same technique as operation-workspace.spec.ts's own dragMarker — maplibre-gl's
// marker drag needs a real pause between steps for its drag-threshold detection.
async function dragMarker(page: Page, marker: Locator, dx: number, dy: number) {
	const box = await marker.boundingBox()
	if (!box) throw new Error('marker not measurable')
	const startX = box.x + box.width / 2
	const startY = box.y + box.height / 2
	await page.mouse.move(startX, startY)
	await page.waitForTimeout(150)
	await page.mouse.down()
	const steps = 8
	for (let i = 1; i <= steps; i++) {
		await page.mouse.move(startX + (dx * i) / steps, startY + (dy * i) / steps)
		await page.waitForTimeout(30)
	}
	await page.mouse.up()
}

async function placeAsset(page: Page, assetName: string) {
	// The icon rail's Coordination tab (scoped by the rail's unique "Paramètres" tab) —
	// distinct from the Paramètres sub-nav's own "Équipes" entry, which may still be
	// on screen when this runs straight after creating a Moyen in settings.
	await page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
		.getByRole('link', { name: /^Pilotage$/ })
		.click()
	const assetRow = page.locator('[data-testid="asset-row"]').filter({ hasText: assetName })
	await clickRowAction(assetRow, 'Placer sur la carte')
	const marker = assetMarkerNamed(page, assetName)
	await expect(marker).toBeVisible()
	return marker
}

// Two Moyens placed and separated on the map (new placements land at the same
// default center, which would make them steal each other's clicks) — each
// created individually via the Paramètres "Créer un moyen" dialog.
async function setUpOperationWithTwoPlacedAssets(page: Page) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Grp Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()
	await page.getByRole('link', { name: orgName }).click()

	const opName = `E2E Grp Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const teamName = `E2E Grp Team ${crypto.randomUUID()}`
	const asset1Name = `E2E Grp Asset1 ${crypto.randomUUID()}`
	const asset2Name = `E2E Grp Asset2 ${crypto.randomUUID()}`
	// Team/Moyen creation lives in the Paramètres tab's sub-sections (ParametresNav),
	// scoped by its "Paramètres" name.
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer une équipe' }).click()
	await page.getByLabel('Nom').fill(teamName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une équipe' }).click()
	await expect(page.getByText(teamName)).toBeVisible()

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	for (const name of [asset1Name, asset2Name]) {
		await createAsset(page, name)
	}

	const asset1Marker = await placeAsset(page, asset1Name)
	// Drags now require confirmation before they persist.
	await (await dragMarkerAwaitingConfirmation(page, asset1Marker, -150, -80)).click()
	const asset2Marker = await placeAsset(page, asset2Name)

	return { asset1Name, asset2Name, asset1Marker, asset2Marker }
}

test('menu groupé (2 sélectionnés) : Editer masqué, Envoyer vers un POI en masse, sélection vidée', async ({
	page,
}) => {
	const { asset1Name, asset2Name, asset1Marker, asset2Marker } =
		await setUpOperationWithTwoPlacedAssets(page)

	// Select both (plain click toggles selection).
	await asset1Marker.click()
	await asset2Marker.click()

	const groupMenu = page.getByTestId('asset-group-context-menu')
	await asset1Marker.click({ button: 'right' })
	await expect(groupMenu).toBeVisible()
	await expect(groupMenu.getByRole('button', { name: 'Modifier' })).toHaveCount(0)
	await expect(groupMenu.getByRole('button', { name: 'Envoyer vers un POI' })).toBeVisible()
	await expect(groupMenu.getByRole('button', { name: 'Supprimer' })).toBeVisible()

	// Create a POI, dragged away from the default center so it doesn't overlap
	// either Moyen marker.
	const poiName = `E2E Grp POI ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await clickCreatePoiButton(page)
	const poiDialog = page.getByRole('dialog')
	await poiDialog.getByLabel('Nom').fill(poiName)
	await poiDialog.getByRole('button', { name: 'Enregistrer' }).click()
	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: poiName })
	await expect(poiMarker).toBeVisible()
	await (await dragMarkerAwaitingConfirmation(page, poiMarker, 150, 100)).click()

	await page.getByRole('link', { name: /^Pilotage$/ }).click()
	await asset1Marker.click({ button: 'right' })
	await groupMenu.getByRole('button', { name: 'Envoyer vers un POI' }).click()
	const assignDialog = page.getByRole('dialog')
	await expect(assignDialog.getByText(poiName)).toBeVisible()
	await assignDialog.getByRole('button', { name: poiName }).click()
	await expect(assignDialog).toBeHidden()

	// Both Moyens are now assigned to the POI.
	await poiMarker.click({ button: 'right' })
	await page.getByRole('button', { name: 'Assigner un Moyen' }).click()
	const reverseDialog = page.getByRole('dialog')
	await expect(
		reverseDialog.locator('label', { hasText: asset1Name }).locator('input[type="checkbox"]'),
	).toBeChecked()
	await expect(
		reverseDialog.locator('label', { hasText: asset2Name }).locator('input[type="checkbox"]'),
	).toBeChecked()
	await page.keyboard.press('Escape')

	// Selection was cleared by the bulk action — right-clicking a Moyen now opens
	// the single-item menu again, not the grouped one.
	await asset1Marker.click({ button: 'right' })
	await expect(page.getByTestId('asset-context-menu')).toBeVisible()
	await expect(groupMenu).toBeHidden()
})

test('menu groupé (1 sélectionné) : Editer reste disponible ; Supprimer en masse (2) confirme le nombre', async ({
	page,
}) => {
	const { asset1Name, asset1Marker, asset2Marker } = await setUpOperationWithTwoPlacedAssets(page)

	// A single-item selection still routes through the grouped menu, with Editer visible.
	await asset1Marker.click()
	const groupMenu = page.getByTestId('asset-group-context-menu')
	await asset1Marker.click({ button: 'right' })
	await expect(groupMenu).toBeVisible()
	await expect(groupMenu.getByRole('button', { name: 'Modifier' })).toBeVisible()
	await groupMenu.getByRole('button', { name: 'Modifier' }).click()
	await expect(page.getByRole('dialog').getByLabel('Nom')).toHaveValue(asset1Name)
	await page.keyboard.press('Escape')

	// asset1 is already selected from the step above — add asset2 to bulk-delete both.
	await asset2Marker.click()
	await asset1Marker.click({ button: 'right' })
	await groupMenu.getByRole('button', { name: 'Supprimer' }).click()
	const confirmDialog = page.getByRole('alertdialog')
	await expect(confirmDialog).toContainText('2 moyens')
	await confirmDialog.getByRole('button', { name: 'Supprimer' }).click()

	await expect(page.getByTestId('asset-marker')).toHaveCount(0)
})
