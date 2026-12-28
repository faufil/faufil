import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// With no Périmètre, a click, a move and a second click on the map of Paramètres ›
// Zone et itinéraires draw the frame; « Enregistrer » saves the corners where the clicks
// were. Resizing a saved frame: perimeter-define-on-map.spec.ts.

async function createOperationAndEnter(page: Page) {
	await createOrgAndEnter(page, 'E2E Perimeter Draw Org')

	const opName = `E2E Perimeter Draw Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

type MapHandle = {
	__maplibre: { unproject: (p: [number, number]) => { lng: number; lat: number } }
}

test('on an empty map, two clicks draw the frame, and it saves', async ({ page }) => {
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)
	await page.goto(`/operations/${operationId}/parametres/zone`)

	const map = page.getByTestId('perimeter-map').locator('.maplibregl-map')
	await expect.poll(() => map.evaluate((el) => '__maplibre' in el)).toBe(true)
	await page.waitForTimeout(500) // terra-draw starts its rectangle mode after the map's load
	const box = await map.boundingBox()
	if (!box) throw new Error('map not rendered')
	// Away from the zoom buttons (top right) and the attribution (bottom right).
	// Whole pixels, so the click lands on the point unprojected below.
	const at = (x: number, y: number): [number, number] => [
		Math.round(box.width * x),
		Math.round(box.height * y),
	]
	const from = at(0.3, 0.3)
	const to = at(0.6, 0.7)
	const unproject = (point: [number, number]) =>
		map.evaluate((el, at) => (el as unknown as MapHandle).__maplibre.unproject(at), point)
	const northWest = await unproject(from)
	const southEast = await unproject(to)

	await page.mouse.click(box.x + from[0], box.y + from[1])
	await page.mouse.move(box.x + to[0], box.y + to[1], { steps: 20 })
	await page.mouse.click(box.x + to[0], box.y + to[1])
	await expect(page.getByText('Modifié', { exact: true })).toBeVisible()
	await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
	await expect(page.getByText('Modifié', { exact: true })).toHaveCount(0)

	await page.reload()
	await page.getByRole('button', { name: 'Coordonnées' }).click()
	const read = async (label: string) =>
		Number(await page.getByLabel(label, { exact: true }).inputValue())
	// The corners are the clicked points, rounded to 5 decimals by the draft.
	expect(await read('Ouest')).toBeCloseTo(northWest.lng, 2)
	expect(await read('Nord')).toBeCloseTo(northWest.lat, 2)
	expect(await read('Est')).toBeCloseTo(southEast.lng, 2)
	expect(await read('Sud')).toBeCloseTo(southEast.lat, 2)
})
