import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { psql } from './psql'
import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// A Zone drawn with a finger on a phone, in Chromium with touch emulated: four taps
// put four vertices, « Annuler » leaves no shape on the map and no Zone in the database, four
// taps again, « Terminer » opens the creation dialog, which saves the Zone. The unit test
// (phone-zone-draw.test.ts) drives terra-draw without a map; this one goes through MapLibre's
// own touch handling (dragPan included) on the real canvas.
test.setTimeout(180_000)
const SLOW = { timeout: 30_000 }
const CAPTURE = path.resolve(
	__dirname,
	'../../../docs/design-refs/2557-coordination-telephone/impl/07-zone-terminer-tactile.png',
)

type MapHandle = {
	__maplibre: {
		getStyle: () => { sources: Record<string, { type: string }> }
		getSource: (id: string) => { _data?: unknown; serialize?: () => { data?: unknown } }
	}
}

// The polygon features terra-draw holds on the map: what its MapLibre sources render.
async function drawnPolygons(page: Page): Promise<number> {
	return page.locator('.maplibregl-map').evaluate((el) => {
		const map = (el as unknown as MapHandle).__maplibre
		let count = 0
		for (const [id, source] of Object.entries(map.getStyle().sources)) {
			if (source.type !== 'geojson' || !id.startsWith('td-')) continue
			const data = map.getSource(id).serialize?.().data as
				| { features?: { geometry: { type: string } }[] }
				| undefined
			count += (data?.features ?? []).filter((f) => f.geometry.type === 'Polygon').length
		}
		return count
	})
}

test('a Zone of four taps: cancel leaves nothing, then « Terminer » creates it', async ({
	browser,
}) => {
	// Sign-up and the Operation, on a desktop page; then the same session on a touch phone.
	const desktop = await browser.newContext({ locale: 'fr-FR' })
	const setup = await desktop.newPage()
	await loginAsNewUser(setup)
	await createOrgAndEnter(setup, 'E2E Phone Zone Org')
	const opName = `E2E Phone Zone Op ${crypto.randomUUID()}`
	await setup.getByRole('button', { name: 'Créer une opération' }).first().click()
	await setup.getByLabel('Nom').fill(opName)
	await setup.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await setup.getByRole('link', { name: opName, exact: true }).click()
	await expect(setup).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	const operationId = new URL(setup.url()).pathname.split('/')[2]
	const storageState = await desktop.storageState()
	await desktop.close()
	// A Zone Type of its own, so the test does not depend on the Organization's catalog.
	psql(
		`insert into zone_types (id, operation_id, name, stroke_color) values (gen_random_uuid(), '${operationId}', 'Secteur tactile', '#d97706')`,
	)
	const zoneCount = () =>
		Number(psql(`select count(*) from zones where operation_id = '${operationId}'`))

	const phone = await browser.newContext({
		locale: 'fr-FR',
		storageState,
		viewport: { width: 390, height: 844 },
		hasTouch: true,
		isMobile: true,
		deviceScaleFactor: 2,
	})
	const page = await phone.newPage()
	// Centred on Paris, zoomed in: away from the first-Moyen framing.
	await page.goto(`/operations/${operationId}/poi?lat=48.8566&lon=2.3522&zoom=14`)
	const map = page.locator('.maplibregl-map')
	await expect.poll(() => map.evaluate((el) => '__maplibre' in el), SLOW).toBe(true)

	await page.getByRole('button', { name: 'Ajouter', exact: true }).tap()
	await page.getByRole('button', { name: 'Zone', exact: true }).tap()
	await page.getByRole('button', { name: 'Dessiner', exact: true }).tap()
	const bar = page.getByTestId('phone-draw-bar')
	await expect(bar).toBeVisible()
	// A new Opération has no Périmètre: its prompt would sit on « Annuler ».
	await expect(page.getByRole('link', { name: 'Définir le Périmètre' })).toHaveCount(0)
	await page.waitForTimeout(500) // terra-draw starts its polygon mode after the button

	// Four taps above the drawing bar, inside the visible part of the map.
	const box = await map.boundingBox()
	const barBox = await bar.boundingBox()
	if (!box || !barBox) throw new Error('map not rendered')
	const top = box.y + 140 // below the header and the round buttons
	const bottom = barBox.y - 40
	const corners: [number, number][] = [
		[box.x + box.width * 0.3, top],
		[box.x + box.width * 0.7, top],
		[box.x + box.width * 0.7, bottom],
		[box.x + box.width * 0.3, bottom],
	]
	const finish = bar.getByRole('button', { name: 'Terminer' })
	async function tapFourVertices() {
		for (const [index, [x, y]] of corners.entries()) {
			await page.touchscreen.tap(Math.round(x), Math.round(y))
			await page.waitForTimeout(250) // a tap, not a double tap
			if (index === 1) await expect(finish).toBeDisabled()
		}
		await expect(finish).toBeEnabled()
		expect(await drawnPolygons(page)).toBe(1)
	}

	await tapFourVertices()
	await bar.getByRole('button', { name: 'Annuler' }).tap()
	await expect(bar).toHaveCount(0)
	await expect.poll(() => drawnPolygons(page)).toBe(0)
	expect(zoneCount()).toBe(0)

	// Again, from « Ajouter ».
	await page.getByRole('button', { name: 'Ajouter', exact: true }).tap()
	await page.getByRole('button', { name: 'Zone', exact: true }).tap()
	await page.getByRole('button', { name: 'Dessiner', exact: true }).tap()
	await expect(bar).toBeVisible()
	await page.waitForTimeout(500)
	await tapFourVertices()
	await page.screenshot({ path: CAPTURE })
	await finish.tap()

	const dialog = page.getByRole('dialog')
	await expect(dialog).toBeVisible()
	await dialog.getByRole('textbox').first().fill('Zone au doigt')
	await dialog.getByRole('button', { name: /Créer|Enregistrer/ }).tap()
	await expect.poll(zoneCount, SLOW).toBe(1)
	// Four vertices and the closing one.
	const ring = Number(
		psql(
			`select jsonb_array_length(geometry->'coordinates'->0) from zones where operation_id = '${operationId}'`,
		),
	)
	expect(ring).toBe(5)
	await phone.close()
})
