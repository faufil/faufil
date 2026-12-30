import { expect, test } from '@playwright/test'

import { clickRowAction } from './asset-row-helpers'
import { dragOnto } from './drag-helpers'
import { openOperation } from './open-operation'
import { createOrganizationInDialog } from './organization-helpers'
import { createAsset, loginAsNewUser } from './test-helpers'

// Same non-batched tRPC HTTP protocol as position-tracking.spec.ts's own
// reportPosition — standing in for the real App Terrain (not built yet).
// Derive the API base from E2E_API_PORT, matching playwright.config.ts, so the
// fetch reaches whatever port the suite booted the API on (defaults to 3002).
const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`

async function reportPosition(
	page: import('@playwright/test').Page,
	operationId: string,
	position: { lat: number; lon: number; accuracy: number },
) {
	const status = await page.evaluate(
		async ([apiUrl, opId, pos]) => {
			const response = await fetch(`${apiUrl}/trpc/position.report`, {
				method: 'POST',
				credentials: 'include',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					operationId: opId,
					lat: pos.lat,
					lon: pos.lon,
					accuracy: pos.accuracy,
					capturedAt: new Date().toISOString(),
				}),
			})
			return response.status
		},
		[API_URL, operationId, position] as const,
	)
	expect(status).toBe(200)
}

// App PC debug view onto the raw `positions` table, reached from a
// selected Moyen's "…" menu.
test('debug positions dialog shows raw per-reading data, with its unfiltered badge', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Debug Pos Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Debug Pos Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()

	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	// /operations/<id>/<tab> — the id is the 3rd segment (the workspace now
	// redirects the bare URL to a tab), not the last.
	const operationId = new URL(page.url()).pathname.split('/')[2] as string

	const assetName = `E2E Debug Pos Asset ${crypto.randomUUID()}`
	// Moyen creation lives in the Paramètres tab's Moyens sub-section (ParametresNav),
	// scoped by its "Paramètres" name; the icon rail (scoped by its unique
	// "Paramètres" tab) carries the operational Coordination tab used for map placement.
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	const railNav = page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await createAsset(page, assetName)
	await expect(page.getByText(assetName).first()).toBeVisible()

	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	const assetRow = page.getByTestId('asset-row').filter({ hasText: assetName })
	await expect(assetRow).toBeVisible()

	// No reading reported yet — the dialog shows the explicit empty state, and
	// the debug marker (never a normal-operator-flow element) is visible either way.
	await clickRowAction(assetRow, 'Actions du moyen')
	await page.getByRole('menuitem', { name: 'Positions enregistrées' }).click()
	const dialog = page.getByRole('dialog')
	await expect(dialog.getByText('Toutes les positions reçues, sans filtre')).toBeVisible()
	await expect(dialog.getByText('Aucune lecture enregistrée')).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(dialog).toBeHidden()

	// Creator is Operation Admin by construction and starts with no Assignment —
	// same drag-onto-asset-row setup as position-tracking.spec.ts.
	// Entered via the labelled "Modifier" button.
	await page.getByRole('button', { name: 'Modifier' }).click()
	const poolMemberRow = page.getByTestId('pool-member-row').filter({ hasText: 'E2E Test User' })
	await expect(poolMemberRow).toBeVisible()
	await dragOnto(page, poolMemberRow, assetRow)
	await expect(page.getByTestId('pool-member-row')).toHaveCount(0)
	// Exiting edit mode is now a distinct button.
	await page.getByRole('button', { name: 'Terminer', exact: true }).click()
	openOperation(operationId)
	await reportPosition(page, operationId, { lat: 48.8566, lon: 2.3522, accuracy: 10 })
	await reportPosition(page, operationId, { lat: 48.86, lon: 2.36, accuracy: 8 })

	await clickRowAction(assetRow, 'Actions du moyen')
	await page.getByRole('menuitem', { name: 'Positions enregistrées' }).click()
	await expect(dialog.getByText('Toutes les positions reçues, sans filtre')).toBeVisible()
	await expect(dialog.getByText('E2E Test User')).toHaveCount(2)
	await expect(dialog.getByText('48.85660, 2.35220')).toBeVisible()
	await expect(dialog.getByText('48.86000, 2.36000')).toBeVisible()

	// The map draws this single crew member's raw positions as a line
	// while the dialog is open, but the legend (secondary color-identity
	// encoding) only earns its clutter once there's more than one line to
	// tell apart — a lone user's own name is already in the dialog/row.
	await expect(page.getByTestId('debug-positions-legend')).toBeHidden()
})
