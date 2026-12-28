import { type Locator, type Page, expect, test } from '@playwright/test'

import { assetMarkerNamed, clickRowAction } from './asset-row-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import {
	clickCreatePoiButton,
	createAsset,
	dragMarkerAwaitingConfirmation,
	loginAsNewUser,
} from './test-helpers'

// Same technique as operation-workspace.spec.ts's own dragMarker — maplibre-gl's marker
// drag needs a real pause between steps for its drag-threshold detection.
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

// §5.4 — no ORS_BASE_URL configured in this environment (docker-compose's `ors` service is
// opt-in, not started by default/in CI — see README's "Routage (ORS, §5.4)"), so every
// route computation deterministically resolves to `unavailable`. That's exactly the
// "indicate explicitly rather than showing nothing" case this test can exercise reliably;
// the `status: 'ok'` + rendered line-layer path is covered by packages/shared/src's mocked
// RoutingProvider tests instead.
test('POI Assignment route: unavailable status is indicated, Recalculer works, no misleading map notice', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Route Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Route Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const teamName = `E2E Route Team ${crypto.randomUUID()}`
	const assetName = `E2E Route Asset ${crypto.randomUUID()}`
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

	const poiName = `E2E Route POI ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await clickCreatePoiButton(page)
	const poiDialog = page.getByRole('dialog')
	await poiDialog.getByLabel('Nom').fill(poiName)
	await poiDialog.getByRole('button', { name: 'Enregistrer' }).click()
	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: poiName })
	await expect(poiMarker).toBeVisible()
	// Drags require confirmation before they persist — moves the POI away from the
	// Asset marker (both default to the same map center) so clicks resolve unambiguously.
	await (await dragMarkerAwaitingConfirmation(page, poiMarker, 150, -80)).click()

	await page.getByRole('link', { name: /^Pilotage$/ }).click()

	// Dispatch the Asset to the POI — this auto-triggers the route computation.
	await assetMarker.click()
	await poiMarker.click({ button: 'right' })
	const poiMenu = page.getByTestId('poi-context-menu')
	await expect(poiMenu).toBeVisible()
	await poiMenu.getByRole('button', { name: 'Aller ici' }).click()
	await expect(poiMenu).toBeHidden()

	// No route ever reaches status: 'ok' in this environment, so the map's route-line
	// legend/warning must never appear (nothing to warn about). This also means the
	// dismiss-and-never-reappear behavior can't be driven through a real route
	// here (same ORS limitation as above) — it's covered instead by
	// route-suggestion-notice.test.ts's unit test on the underlying persistence logic.
	await expect(page.getByTestId('route-suggestion-notice')).toHaveCount(0)

	// Open the reverse dialog (POI fixed, Asset checklist) — this is where the
	// per-assignment route status and the manual "Recalculer" action live.
	const openAssignDialog = async () => {
		await poiMarker.click({ button: 'right' })
		await page.getByRole('button', { name: 'Assigner un Moyen' }).click()
		return page.getByRole('dialog')
	}
	let assignDialog = await openAssignDialog()
	// The row, not its label: the route warning and Recalculer sit next to the label.
	let assignRow = assignDialog.locator('div:has(> label)').filter({ hasText: assetName })
	await expect(assignRow.locator('input[type="checkbox"]')).toBeChecked()

	// `assign`'s route computation is fire-and-forget server-side (packages/shared/src/
	// routers/poi-assignment.ts) — the dialog's listRoutes query only fetches once on
	// mount, so re-open it until the row lands rather than assuming it's already there.
	await expect
		.poll(
			async () => {
				const visible = await assignRow.getByLabel('Itinéraire indisponible').isVisible()
				if (!visible) {
					await page.keyboard.press('Escape')
					assignDialog = await openAssignDialog()
					assignRow = assignDialog.locator('div:has(> label)').filter({ hasText: assetName })
				}
				return visible
			},
			{ timeout: 10_000, intervals: [300] },
		)
		.toBe(true)

	// `unavailable` status must be indicated explicitly, not silently hidden.
	await expect(assignRow.getByLabel('Itinéraire indisponible')).toBeVisible()

	// Manual recalculation doesn't error and the row stays assigned/indicated.
	await assignRow.getByRole('button', { name: "Recalculer l'itinéraire" }).click()
	await expect(assignRow.locator('input[type="checkbox"]')).toBeChecked()
	await expect(assignRow.getByLabel('Itinéraire indisponible')).toBeVisible()
})
