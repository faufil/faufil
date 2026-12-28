import { expect, test } from '@playwright/test'

import {
	clickCreatePoiButton,
	createOperationAndGoToMembers,
	createOrgAndEnter,
	loginAsNewUser,
} from './test-helpers'

test.use({ locale: 'fr-FR' })

// Far enough from the default center (Paris) that a marker here is off screen at zoom 10.
const LYON = { lat: '45.764', lon: '4.8357', zoom: '14' }

// The basemap style can take tens of seconds to load. Camera moves that happen
// meanwhile (the container resize) are not the operator's, so they must neither land in
// the URL nor close the door on the first-load framing.
test("un fond de carte lent n'empêche pas de cadrer l'Opération sur son terrain", async ({
	page,
}) => {
	test.setTimeout(120_000)
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await createOrgAndEnter(page, 'E2E Framing Org')
	await createOperationAndGoToMembers(page, 'E2E Framing Op')

	const operationId = new URL(page.url()).pathname.split('/')[2]
	const workspace = `/operations/${operationId}/poi`

	// A POI in Lyon: created at the view center, itself pinned through the URL.
	await page.goto(`${workspace}?${new URLSearchParams(LYON)}`)
	await clickCreatePoiButton(page)
	const dialog = page.getByRole('dialog')
	const poiName = `E2E Framing POI ${crypto.randomUUID()}`
	await dialog.getByLabel('Nom').fill(poiName)
	await dialog.getByRole('button', { name: 'Enregistrer' }).click()
	const marker = page.getByTestId('poi-marker').filter({ hasText: poiName })
	await expect(marker).toBeVisible()

	await page.evaluate(() => window.localStorage.clear())
	await page.route('**/tiles.openfreemap.org/styles/**', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 11_000))
		await route.continue()
	})
	await page.goto(workspace)
	// The container changes size while the style is still on its way: maplibre resizes
	// and emits a 'moveend' nobody asked for, at the default center.
	await page.locator('.maplibregl-ctrl-zoom-in').waitFor()
	await page.setViewportSize({ width: 1100, height: 650 })

	await expect(marker).toBeInViewport({ timeout: 30_000 })
	// Longer than the move-end debounce: nothing programmatic may have been written.
	await page.waitForTimeout(1_000)
	expect(new URL(page.url()).searchParams.get('lat')).toBeNull()
	const remembered = await page.evaluate(() =>
		Object.keys(window.localStorage).filter((key) => key.startsWith('faufil-map-last-viewed')),
	)
	expect(remembered).toEqual([])
})

// A lone wheel notch reaches MapLibre's 'moveend' without its DOM event.
test('un seul cran de molette mémorise le cadrage', async ({ page }) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await createOrgAndEnter(page, 'E2E Wheel Org')
	await createOperationAndGoToMembers(page, 'E2E Wheel Op')

	const operationId = new URL(page.url()).pathname.split('/')[2]
	await page.goto(`/operations/${operationId}/poi?${new URLSearchParams(LYON)}`)
	await page.locator('.maplibregl-ctrl-zoom-in').waitFor()
	// Let the load settle: the notch must be alone, with no other camera move around it.
	await page.waitForTimeout(3_000)
	await page.locator('.maplibregl-canvas').hover()
	await page.mouse.wheel(0, -100)

	await expect.poll(() => Number(new URL(page.url()).searchParams.get('zoom'))).toBeGreaterThan(14)
	const remembered = await page.evaluate(() =>
		Object.keys(window.localStorage).filter((key) => key.startsWith('faufil-map-last-viewed')),
	)
	expect(remembered).toHaveLength(1)
})
