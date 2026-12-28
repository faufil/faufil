import { type Locator, type Page, expect, test } from '@playwright/test'

import { assetMarkerNamed, clickRowAction } from './asset-row-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import { clickCreatePoiButton, loginAsNewUser } from './test-helpers'

// maplibre-gl's own Marker dragging (not dnd-kit) needs a real pause between steps for
// its drag-threshold detection to register — a single fast `mouse.move` sequence with
// no delay leaves the marker exactly where it started.
async function dragMarker(page: Page, marker: Locator, dx: number, dy: number) {
	const box = await marker.boundingBox()
	if (!box) throw new Error('marker not measurable')
	const startX = box.x + box.width / 2
	const startY = box.y + box.height / 2
	await page.mouse.move(startX, startY)
	// A just-closed dialog's overlay is still fading out and intercepts pointer
	// events for a moment — mousedown during that window lands on the overlay,
	// not the marker, so maplibre's own drag handler (which checks the mousedown
	// target) never engages.
	await page.waitForTimeout(150)
	await page.mouse.down()
	const steps = 8
	for (let i = 1; i <= steps; i++) {
		await page.mouse.move(startX + (dx * i) / steps, startY + (dy * i) / steps)
		await page.waitForTimeout(30)
	}
	await page.mouse.up()
	return box
}

test("Points d'intérêt, Messages, and manual Moyen placement all work end-to-end", async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Workspace Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Workspace Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()

	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	// Set up a Team + Asset via the Paramètres tab's sub-sections (needed for Messages
	// and manual placement) — scoped by the "Paramètres" settings sidebar.
	const teamName = `E2E Team ${crypto.randomUUID()}`
	const assetName = `E2E Asset ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer une équipe' }).click()
	await page.getByLabel('Nom').fill(teamName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une équipe' }).click()
	await expect(page.getByText(teamName)).toBeVisible()

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer un moyen' }).click()
	await page.getByLabel('Nom').fill(assetName)
	// Type defaults to the Operation's first configured AssetType.
	await page.getByRole('dialog').getByLabel('Statut').selectOption({ label: 'Actif' })
	await page.getByRole('dialog').getByRole('button', { name: 'Créer un moyen' }).click()
	await expect(page.getByText(assetName).first()).toBeVisible()

	// --- Points d'intérêt ---
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await clickCreatePoiButton(page)

	const poiDialog = page.getByRole('dialog')
	await expect(poiDialog.getByLabel('Nom')).toHaveValue('Nouveau point')
	const poiName = `E2E POI ${crypto.randomUUID()}`
	await poiDialog.getByLabel('Nom').fill(poiName)
	await poiDialog.getByLabel('Dangereux').check()
	await poiDialog.getByRole('button', { name: 'Enregistrer' }).click()

	const poiMarker = page.getByTestId('poi-marker')
	await expect(poiMarker.getByText(poiName)).toBeVisible()
	await expect(poiMarker).toBeVisible()
	const poiBox = await dragMarker(page, poiMarker, 150, -80)
	await expect(async () => {
		const movedBox = await poiMarker.boundingBox()
		expect(movedBox).not.toEqual(poiBox)
	}).toPass()

	// --- Messages (one fil per interlocutor, the fil *is* the target —
	// no merged "Tous" view anymore) ---
	await page.getByRole('link', { name: /^Messages\b/ }).click()
	await page.getByRole('button', { name: teamName }).click()
	const messageText = `E2E message ${crypto.randomUUID()}`
	await page.getByPlaceholder(`Message à ${teamName}…`).fill(messageText)
	// `exact` — the App PC header's "Envoyer un retour" (Feedback) button
	// otherwise also matches a substring "Envoyer".
	await page.getByRole('button', { name: 'Envoyer', exact: true }).click()
	// The conversation, not the fil list, whose row previews the last message.
	const conversation = page.getByRole('log')
	await expect(conversation.getByText(messageText)).toBeVisible()

	// "Toute l'Opération" is its own target audience (`operation`), not a client-side merge of
	// every fil: a message sent to the Team's fil must not leak
	// into it.
	await page.getByRole('button', { name: "Toute l'Opération" }).click()
	await expect(conversation.getByText(messageText)).not.toBeVisible()

	// --- Manual Moyen placement ---
	await page.getByRole('link', { name: /^Pilotage$/ }).click()
	const assetRow = page.locator('[data-testid="asset-row"]').filter({ hasText: assetName })
	await clickRowAction(assetRow, 'Placer sur la carte')

	const assetMarker = assetMarkerNamed(page, assetName)
	await expect(assetMarker).toBeVisible()
	const assetBox = await dragMarker(page, assetMarker, -150, 100)
	await expect(async () => {
		const movedBox = await assetMarker.boundingBox()
		expect(movedBox).not.toEqual(assetBox)
	}).toPass()

	// Persists across reload.
	await page.reload()
	await page.getByRole('link', { name: /^Pilotage$/ }).click()
	await expect(assetMarkerNamed(page, assetName)).toBeVisible()
})
