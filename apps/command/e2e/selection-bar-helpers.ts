import { type Page, expect } from '@playwright/test'

import { assetMarkerNamed, clickRowAction } from './asset-row-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import {
	createAsset,
	dragMarkerAwaitingConfirmation,
	loginAsNewUser,
	pinMapViewport,
} from './test-helpers'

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

// Org → operation → team → two Moyens placed and separated on the map — new
// placements land at the same default center, which would make them steal each
// other's clicks, so the first one is dragged away.
export async function setUpOperationWithTwoPlacedAssets(page: Page) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Sel Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Sel Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	// A fixed camera: placements land at a known point and stay there, instead of
	// the first one dragging the whole viewport onto itself (the auto-framing).
	await pinMapViewport(page)

	const teamName = `E2E Sel Team ${crypto.randomUUID()}`
	const asset1Name = `E2E Sel Asset1 ${crypto.randomUUID()}`
	const asset2Name = `E2E Sel Asset2 ${crypto.randomUUID()}`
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
	// Drags require confirmation before they persist.
	await (await dragMarkerAwaitingConfirmation(page, asset1Marker, -150, -80)).click()
	const asset2Marker = await placeAsset(page, asset2Name)

	return { asset1Marker, asset2Marker, asset1Name, asset2Name }
}
