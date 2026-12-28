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

// Shared "org → operation → team → asset placed on the map" setup used by both
// tests below — each creates its own Organization/Operation so the two tests
// stay fully isolated from one another.
async function setUpOperationWithPlacedAsset(page: import('@playwright/test').Page) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Ctx Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Ctx Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()

	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const teamName = `E2E Ctx Team ${crypto.randomUUID()}`
	const assetName = `E2E Ctx Asset ${crypto.randomUUID()}`
	// Team/Moyen creation lives in the Paramètres tab's sub-sections (ParametresNav).
	// Scope the sub-nav by its "Paramètres" name, and the icon rail by its
	// unique "Paramètres" tab — both carry an "Équipes" control, so an unscoped
	// getByRole would be ambiguous.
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
	await createAsset(page, assetName)
	await expect(page.getByText(assetName).first()).toBeVisible()

	// Map placement lives on the operational Coordination tab (icon rail), not in settings.
	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	const assetRow = page.locator('[data-testid="asset-row"]').filter({ hasText: assetName })
	await clickRowAction(assetRow, 'Placer sur la carte')

	const assetMarker = assetMarkerNamed(page, assetName)
	await expect(assetMarker).toBeVisible()

	return { assetName }
}

test('right-click on an unselected Moyen: menu dismissal, Editer, Envoyer vers un POI', async ({
	page,
}) => {
	const { assetName } = await setUpOperationWithPlacedAsset(page)
	const assetMarker = assetMarkerNamed(page, assetName)
	const menu = page.getByTestId('asset-context-menu')

	// Opens with all three actions, anchored near the click point (beyond
	// "visible" — `left`/`top` are viewport-relative, and this container isn't at
	// the viewport origin, so a naive `position: absolute` menu would render far
	// from the marker while still passing a plain `toBeVisible()` check).
	const markerBox = await assetMarker.boundingBox()
	if (!markerBox) throw new Error('marker not measurable')
	await assetMarker.click({ button: 'right' })
	await expect(menu).toBeVisible()
	const menuBox = await menu.boundingBox()
	if (!menuBox) throw new Error('menu not measurable')
	expect(Math.abs(menuBox.x - (markerBox.x + markerBox.width / 2))).toBeLessThan(200)
	expect(Math.abs(menuBox.y - (markerBox.y + markerBox.height / 2))).toBeLessThan(200)
	await expect(menu.getByRole('button', { name: 'Modifier' })).toBeVisible()
	await expect(menu.getByRole('button', { name: 'Envoyer vers un POI' })).toBeVisible()
	await expect(menu.getByRole('button', { name: 'Supprimer' })).toBeVisible()
	// The dismiss listener is window-level, so any click outside the menu works —
	// picking the (always-present, non-interactive) breadcrumb heading specifically
	// avoids accidentally landing on the icon rail and switching tabs away from Coordination.
	await page.getByRole('heading', { level: 1 }).click()
	await expect(menu).toBeHidden()

	// Closes on Escape too.
	await assetMarker.click({ button: 'right' })
	await expect(menu).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(menu).toBeHidden()

	// Editer opens the existing edit dialog, pre-filled.
	await assetMarker.click({ button: 'right' })
	await menu.getByRole('button', { name: 'Modifier' }).click()
	const editDialog = page.getByRole('dialog')
	await expect(editDialog.getByLabel('Nom')).toHaveValue(assetName)
	const renamed = `${assetName} renamed`
	await editDialog.getByLabel('Nom').fill(renamed)
	await editDialog.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(assetMarkerNamed(page, renamed)).toBeVisible()

	// Create a POI to assign to.
	const poiName = `E2E Ctx POI ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await clickCreatePoiButton(page)
	const poiDialog = page.getByRole('dialog')
	await poiDialog.getByLabel('Nom').fill(poiName)
	await poiDialog.getByRole('button', { name: 'Enregistrer' }).click()
	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: poiName })
	await expect(poiMarker).toBeVisible()
	// New POIs drop at the same default map center as a manually-placed Moyen —
	// drag it away so the two markers don't overlap and steal each other's clicks.
	// Drags now require confirmation before they persist.
	await (await dragMarkerAwaitingConfirmation(page, poiMarker, 150, -80)).click()

	// Envoyer vers un POI: single-select list, picking the POI assigns the Moyen.
	await page.getByRole('link', { name: /^Pilotage$/ }).click()
	const renamedMarker = assetMarkerNamed(page, renamed)
	await renamedMarker.click({ button: 'right' })
	await menu.getByRole('button', { name: 'Envoyer vers un POI' }).click()
	const assignDialog = page.getByRole('dialog')
	await expect(assignDialog.getByText(poiName)).toBeVisible()
	await assignDialog.getByRole('button', { name: poiName }).click()
	await expect(assignDialog).toBeHidden()

	// Verify server-side: the POI's own "Assigner un Moyen" dialog shows this
	// Moyen as checked.
	await poiMarker.click({ button: 'right' })
	await page.getByRole('button', { name: 'Assigner un Moyen' }).click()
	const reverseDialog = page.getByRole('dialog')
	const assignedRow = reverseDialog.locator('label', { hasText: renamed })
	await expect(assignedRow.locator('input[type="checkbox"]')).toBeChecked()
})

test('right-click on an unselected Moyen: Supprimer removes it', async ({ page }) => {
	const { assetName } = await setUpOperationWithPlacedAsset(page)
	const assetMarker = assetMarkerNamed(page, assetName)
	const menu = page.getByTestId('asset-context-menu')

	await assetMarker.click({ button: 'right' })
	await menu.getByRole('button', { name: 'Supprimer' }).click()

	const confirmDialog = page.getByRole('alertdialog')
	await expect(confirmDialog).toBeVisible()
	await confirmDialog.getByRole('button', { name: 'Supprimer' }).click()

	await expect(assetMarkerNamed(page, assetName)).toBeHidden()
})
