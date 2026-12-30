import { expect, test } from '@playwright/test'

import { assetMarkerNamed } from './asset-row-helpers'
import { openOperation } from './open-operation'
import { createOrganizationInDialog } from './organization-helpers'
import { assignCurrentUserToAsset, loginAsNewUser, reportPosition } from './test-helpers'

test('assigned crew reports a position, live on the operation map', async ({ page }) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Position Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Position Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()

	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	// /operations/<id>/<tab> — the id is the 3rd segment (the workspace now
	// redirects the bare URL to a tab), not the last.
	const operationId = new URL(page.url()).pathname.split('/')[2] as string

	// Moyen creation lives in the Paramètres tab's Moyens sub-section (scoped by its
	// "Paramètres" name).
	const assetName = `E2E Position Asset ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer un moyen' }).click()
	await page.getByLabel('Nom').fill(assetName)
	// Type defaults to the Operation's first configured AssetType.
	await page.getByRole('dialog').getByLabel('Statut').selectOption({ label: 'Actif' })
	await page.getByRole('dialog').getByRole('button', { name: 'Créer un moyen' }).click()
	await expect(page.getByText(assetName).first()).toBeVisible()

	await assignCurrentUserToAsset(page, assetName)
	openOperation(operationId)
	await reportPosition(page, operationId, { lat: 48.8566, lon: 2.3522, accuracy: 10 })

	const marker = assetMarkerNamed(page, assetName)
	await expect(marker).toBeVisible()
	const initialBox = await marker.boundingBox()

	// Live update via the SSE subscription — a second report (still within the
	// fixed initial viewport, unlike a cross-country jump) moves the same marker
	// without a page reload or a second one appearing.
	await reportPosition(page, operationId, { lat: 48.95, lon: 2.45, accuracy: 8 })
	await expect(assetMarkerNamed(page, assetName)).toHaveCount(1)
	await expect(async () => {
		const movedBox = await marker.boundingBox()
		expect(movedBox).not.toEqual(initialBox)
	}).toPass()
})
