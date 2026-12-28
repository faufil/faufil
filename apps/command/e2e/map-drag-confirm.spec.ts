import { type Locator, type Page, expect, test } from '@playwright/test'

import { assetMarkerNamed, clickRowAction } from './asset-row-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import {
	clickCreatePoiButton,
	createAsset,
	dragMarkerAwaitingConfirmation,
	loginAsNewUser,
	pinMapViewport,
} from './test-helpers'

// Compare marker CENTRES, never their left edge.
//
// A marker is anchored on its centre, and its box is not a constant size: a freshly
// placed one is briefly rendered at 1.1x (measured: 356.57x46.20 settling to
// 324.16x42.00 — exactly 1.1 on both axes). The left edge therefore moves by half the
// width change, 16.2px here, while the centre does not move at all — both measurements
// above put it at 838.0. The old assertion compared `.x`, so it was reading an
// animation as a failure to revert, and no amount of waiting or loosened tolerance
// would have made it measure the right thing.
function centerX(box: { x: number; width: number } | null): number {
	if (!box) throw new Error('marker not measurable')
	return box.x + box.width / 2
}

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

async function setUpOperationWithPlacedAsset(page: Page) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Drag Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()
	await page.getByRole('link', { name: orgName }).click()

	const opName = `E2E Drag Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	// The "Annuler" test asserts the marker returns within 10px of where it
	// started, which any camera movement breaks. The auto-framing fires on the first
	// Moyen of a fresh Operation, asynchronously, and can land between the baseline
	// measurement and the drag. Pinning the viewport removes that variable; its
	// "Confirmer" sibling only ever passed because it asserts a >50px change, large
	// enough to survive the same drift.
	await pinMapViewport(page)

	const teamName = `E2E Drag Team ${crypto.randomUUID()}`
	const assetName = `E2E Drag Asset ${crypto.randomUUID()}`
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
	await clickRowAction(assetRow, 'Placer sur la carte')

	const assetMarker = assetMarkerNamed(page, assetName)
	await expect(assetMarker).toBeVisible()

	return { assetName, assetMarker }
}

test('déplacer un Moyen : popup de confirmation, Confirmer persiste (survit au rechargement)', async ({
	page,
}) => {
	const { assetName, assetMarker } = await setUpOperationWithPlacedAsset(page)
	const originalBox = await assetMarker.boundingBox()
	if (!originalBox) throw new Error('marker not measurable')

	// Popup shows, marker stays at the drop point (not yet persisted).
	await dragMarkerAwaitingConfirmation(page, assetMarker, 150, -80)
	const droppedBox = await assetMarker.boundingBox()
	expect(droppedBox).not.toBeNull()
	expect(Math.abs((droppedBox?.x ?? 0) - originalBox.x)).toBeGreaterThan(50)

	const [response] = await Promise.all([
		page.waitForResponse((res) => res.url().includes('position.setManualPosition')),
		page.getByRole('button', { name: 'Confirmer' }).click(),
	])
	expect(response.ok()).toBe(true)
	await expect(page.getByRole('button', { name: 'Confirmer' })).toBeHidden()

	// Persisted server-side — still at the dropped spot after a reload.
	await page.reload()
	await page.getByRole('link', { name: /^Pilotage$/ }).click()
	const reloadedMarker = assetMarkerNamed(page, assetName)
	await expect(reloadedMarker).toBeVisible()
	const reloadedBox = await reloadedMarker.boundingBox()
	expect(reloadedBox).not.toBeNull()
	expect(Math.abs(centerX(reloadedBox) - centerX(originalBox))).toBeGreaterThan(50)
})

test("déplacer un Moyen : Annuler revient à la position d'origine, rien n'est persisté", async ({
	page,
}) => {
	const { assetName, assetMarker } = await setUpOperationWithPlacedAsset(page)
	const originalBox = await assetMarker.boundingBox()
	if (!originalBox) throw new Error('marker not measurable')

	await dragMarkerAwaitingConfirmation(page, assetMarker, 150, -80)

	await page.getByRole('button', { name: 'Annuler' }).click()
	await expect(page.getByRole('button', { name: 'Confirmer' })).toBeHidden()

	// Reverted client-side immediately, with no mutation ever sent.
	const revertedBox = await assetMarker.boundingBox()
	expect(revertedBox).not.toBeNull()
	expect(Math.abs(centerX(revertedBox) - centerX(originalBox))).toBeLessThan(10)

	await page.reload()
	await page.getByRole('link', { name: /^Pilotage$/ }).click()
	const reloadedMarker = assetMarkerNamed(page, assetName)
	await expect(reloadedMarker).toBeVisible()
	const reloadedBox = await reloadedMarker.boundingBox()
	expect(reloadedBox).not.toBeNull()
	expect(Math.abs(centerX(reloadedBox) - centerX(originalBox))).toBeLessThan(10)
})

test('déplacer un POI : même confirmation, Confirmer persiste', async ({ page }) => {
	await setUpOperationWithPlacedAsset(page)

	const poiName = `E2E Drag POI ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await clickCreatePoiButton(page)
	const poiDialog = page.getByRole('dialog')
	await poiDialog.getByLabel('Nom').fill(poiName)
	await poiDialog.getByRole('button', { name: 'Enregistrer' }).click()
	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: poiName })
	await expect(poiMarker).toBeVisible()
	const originalBox = await poiMarker.boundingBox()
	if (!originalBox) throw new Error('marker not measurable')

	await dragMarkerAwaitingConfirmation(page, poiMarker, 150, -80)
	const [response] = await Promise.all([
		page.waitForResponse((res) => res.url().includes('poi.update')),
		page.getByRole('button', { name: 'Confirmer' }).click(),
	])
	expect(response.ok()).toBe(true)
	await expect(page.getByRole('button', { name: 'Confirmer' })).toBeHidden()

	await page.reload()
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	const reloadedMarker = page.getByTestId('poi-marker').filter({ hasText: poiName })
	await expect(reloadedMarker).toBeVisible()
	const reloadedBox = await reloadedMarker.boundingBox()
	expect(reloadedBox).not.toBeNull()
	expect(Math.abs(centerX(reloadedBox) - centerX(originalBox))).toBeGreaterThan(50)
})
