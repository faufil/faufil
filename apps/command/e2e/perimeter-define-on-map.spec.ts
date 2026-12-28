import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// The saved Périmètre opens selected on the map of Paramètres › Zone et
// itinéraires (terra-draw once refused the rectangle's fixed id and the page fell
// on the error screen). A corner handle resizes it; it stays there after a reload.

async function createOperationAndEnter(page: Page) {
	await createOrgAndEnter(page, 'E2E Perimeter Org')

	const opName = `E2E Perimeter Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

const saved = { west: 5.3, south: 44.7, east: 5.5, north: 44.8 }
type MapHandle = { __maplibre: { project: (p: [number, number]) => { x: number; y: number } } }

test('a corner handle moves, saves, and stays after a reload', async ({ page }) => {
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)
	const modified = page.getByText('Modifié', { exact: true })
	const save = page.getByRole('button', { name: 'Enregistrer', exact: true })

	await page.goto(`/operations/${operationId}/parametres/zone`)
	await page.getByRole('button', { name: 'Coordonnées' }).click()
	for (const [label, value] of [
		['Ouest', saved.west],
		['Sud', saved.south],
		['Est', saved.east],
		['Nord', saved.north],
	] as const) {
		await page.getByLabel(label, { exact: true }).fill(String(value))
	}
	await save.click()
	await expect(modified).toHaveCount(0)
	// The map opens on France and only moves for a frame off screen: reopen the
	// section, which frames the saved perimeter, so its handles are far enough apart.
	await page.reload()

	// Drag the south-west handle west (the north-east one sits under the zoom buttons).
	const map = page.getByTestId('perimeter-map').locator('.maplibregl-map')
	await expect.poll(() => map.evaluate((el) => '__maplibre' in el)).toBe(true)
	await page.waitForTimeout(500) // terra-draw draws the selected frame after the map's load
	await expect(page.getByText("Cette vue n'a pas pu se charger")).toHaveCount(0)
	const box = await map.boundingBox()
	if (!box) throw new Error('map not rendered')
	const project = (lng: number, lat: number) =>
		map.evaluate((el, at) => (el as unknown as MapHandle).__maplibre.project(at), [lng, lat] as [
			number,
			number,
		])
	const from = await project(saved.west, saved.south)
	const to = await project(saved.west - 0.03, saved.south)
	await page.mouse.move(box.x + from.x, box.y + from.y)
	await page.mouse.down()
	await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 20 })
	await page.mouse.up()
	await expect(modified).toBeVisible()

	// Leaving with the changed frame asks first; « Rester » keeps it.
	await page
		.getByRole('navigation', { name: 'Paramètres' })
		.getByRole('link', { name: 'Général' })
		.click()
	await expect(page.getByText('Quitter sans enregistrer le périmètre ?')).toBeVisible()
	await page.getByRole('button', { name: 'Rester' }).click()
	await expect(page.getByRole('alertdialog')).toHaveCount(0)
	await expect(page).toHaveURL(/\/parametres\/zone/)
	await expect(modified).toBeVisible()
	await save.click()
	await expect(modified).toHaveCount(0)

	await page.reload()
	await page.getByRole('button', { name: 'Coordonnées' }).click()
	expect(Number(await page.getByLabel('Ouest', { exact: true }).inputValue())).toBeLessThan(
		saved.west - 0.015,
	)
	expect(Number(await page.getByLabel('Est', { exact: true }).inputValue())).toBeCloseTo(
		saved.east,
		4,
	)
})
