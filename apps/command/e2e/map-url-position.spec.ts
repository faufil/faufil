import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// Org → operation, landing directly on the map tab (Équipes, the default tab,
// already renders it) — no Moyen/POI needed, this only exercises the camera.
async function setUpOperation(page: import('@playwright/test').Page) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Map Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Map Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
}

test("zoomer met à jour lat/lon/zoom dans l'URL, et un reload repart de cette position", async ({
	page,
}) => {
	await setUpOperation(page)

	const zoomIn = page.locator('.maplibregl-ctrl-zoom-in')
	await expect(zoomIn).toBeVisible()

	// No search params on first load — nothing to persist yet.
	expect(new URL(page.url()).searchParams.get('zoom')).toBeNull()

	// Only a gesture reaches the URL, debounced (300ms). The starting zoom depends on the
	// Opération's framing, so the second click is measured against the first.
	const urlZoom = () => new URL(page.url()).searchParams.get('zoom')
	await zoomIn.click()
	await expect.poll(urlZoom, { timeout: 5000 }).not.toBeNull()
	const zoomAfterOneClick = Number(urlZoom())
	await zoomIn.click()
	await expect.poll(() => Number(urlZoom()), { timeout: 5000 }).toBe(zoomAfterOneClick + 1)
	const zoomAfterTwoClicks = Number(urlZoom())
	expect(new URL(page.url()).searchParams.get('lat')).not.toBeNull()
	expect(new URL(page.url()).searchParams.get('lon')).not.toBeNull()

	// Reload: the map must re-initialize from the URL's zoom, not the default framing,
	// proven by one more zoom-in producing zoomAfterTwoClicks + 1.
	await page.reload()
	await expect(page.locator('.maplibregl-ctrl-zoom-in')).toBeVisible()
	expect(Number(new URL(page.url()).searchParams.get('zoom'))).toBe(zoomAfterTwoClicks)

	await page.locator('.maplibregl-ctrl-zoom-in').click()
	await expect
		.poll(() => Number(new URL(page.url()).searchParams.get('zoom')), { timeout: 5000 })
		.toBe(zoomAfterTwoClicks + 1)
})
