import { type Locator, type Page, expect, test } from '@playwright/test'

import { assetMarkerNamed, clickRowAction } from './asset-row-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import {
	clickCreatePoiButton,
	createAsset,
	dragMarkerAwaitingConfirmation,
	loginAsNewUser,
} from './test-helpers'

// Same maplibre-gl drag technique as poi-route.spec.ts / operation-workspace.spec.ts —
// a real pause between steps is needed for the marker's drag-threshold detection.
async function dragMarker(page: Page, marker: Locator, dx: number, dy: number) {
	const box = await marker.boundingBox()
	if (!box) throw new Error('marker not measurable')
	const startX = box.x + box.width / 2
	const startY = box.y + box.height / 2
	await page.mouse.move(startX, startY)
	await page.waitForTimeout(150)
	await page.mouse.down()
	for (let i = 1; i <= 8; i++) {
		await page.mouse.move(startX + (dx * i) / 8, startY + (dy * i) / 8)
		await page.waitForTimeout(30)
	}
	await page.mouse.up()
}

// From the Équipes panel, an Admin/Éditeur can recall a Moyen from its active
// destination (ends the POI Assignment) without reopening the POI's assign dialog. This
// drives the highest seam (the real panel against the real backend) and asserts what the
// operator sees: the "Annuler la destination" menu item only exists once a destination is
// active, recalling it clears the active-destination pill, and a success toast confirms it.
test('recall a Moyen from its destination via the Équipes row menu', async ({ page }) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Recall Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Recall Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	// A team + a Moyen, placed on the map so it can be dispatched.
	const teamName = `E2E Recall Team ${crypto.randomUUID()}`
	const assetName = `E2E Recall Asset ${crypto.randomUUID()}`
	// Team/Moyen creation lives in the Paramètres tab's sub-sections (ParametresNav),
	// scoped by its "Paramètres" name; the icon rail (scoped by its unique
	// "Paramètres" tab) carries the operational Coordination tab used for map placement.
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

	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	const assetRow = page.locator('[data-testid="asset-row"]').filter({ hasText: assetName })

	// Scenario 1 — no active destination yet: no menu item.
	await clickRowAction(assetRow, 'Actions du moyen')
	await expect(page.getByRole('menuitem', { name: 'Annuler la destination' })).toHaveCount(0)
	await page.keyboard.press('Escape')
	await clickRowAction(assetRow, 'Placer sur la carte')
	const assetMarker = assetMarkerNamed(page, assetName)
	await expect(assetMarker).toBeVisible()

	// A POI, dragged away from the Asset so clicks resolve unambiguously.
	const poiName = `E2E Recall POI ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await clickCreatePoiButton(page)
	const poiDialog = page.getByRole('dialog')
	await poiDialog.getByLabel('Nom').fill(poiName)
	await poiDialog.getByRole('button', { name: 'Enregistrer' }).click()
	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: poiName })
	await expect(poiMarker).toBeVisible()
	await (await dragMarkerAwaitingConfirmation(page, poiMarker, 150, -80)).click()

	// Dispatch the Moyen to the POI ("Aller ici").
	await assetMarker.click()
	await poiMarker.click({ button: 'right' })
	const poiMenu = page.getByTestId('poi-context-menu')
	await expect(poiMenu).toBeVisible()
	await poiMenu.getByRole('button', { name: 'Aller ici' }).click()
	await expect(poiMenu).toBeHidden()

	// Scenario 2 — a destination is now active: the row names the POI and the menu
	// item appears.
	await page.getByRole('link', { name: /^Pilotage$/ }).click()
	await expect(assetRow.getByText(poiName)).toBeVisible()
	await clickRowAction(assetRow, 'Actions du moyen')
	const recallItem = page.getByRole('menuitem', { name: 'Annuler la destination' })
	await expect(recallItem).toBeVisible()

	// Recall — immediate, toast-confirmed, and the row no longer names the POI.
	await recallItem.click()
	await expect(page.getByText('Destination annulée.')).toBeVisible()
	await expect(assetRow.getByText(poiName)).toHaveCount(0)

	// Scenario back to 1 — with no destination, the menu item is gone again.
	await clickRowAction(assetRow, 'Actions du moyen')
	await expect(page.getByRole('menuitem', { name: 'Annuler la destination' })).toHaveCount(0)
})
