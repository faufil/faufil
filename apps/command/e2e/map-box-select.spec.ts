import { type Locator, type Page, expect, test } from '@playwright/test'

import { setUpOperationWithTwoPlacedAssets } from './selection-bar-helpers'

// Maj + glisser on the map adds the Moyens inside the box.
test.use({ locale: 'fr-FR' })

async function centreOf(marker: Locator) {
	const box = await marker.boundingBox()
	if (!box) throw new Error('marker not measurable')
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// Corners on the canvas itself, wide of the markers they frame.
async function shiftDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
	await page.keyboard.down('Shift')
	await page.mouse.move(from.x, from.y)
	await page.mouse.down()
	await page.mouse.move(to.x, to.y, { steps: 20 })
}

async function release(page: Page) {
	await page.mouse.up()
	await page.keyboard.up('Shift')
}

test('Maj + glisser : les moyens dans le cadre rejoignent la sélection, la carte ne bouge pas', async ({
	page,
}) => {
	const { asset1Marker, asset2Marker } = await setUpOperationWithTwoPlacedAssets(page)
	const bar = page.getByTestId('selection-bar')
	const frame = page.getByTestId('map-box-select')
	const one = await centreOf(asset1Marker)
	const two = await centreOf(asset2Marker)

	// Around the second Moyen only.
	await shiftDrag(page, { x: two.x - 50, y: two.y - 50 }, { x: two.x + 50, y: two.y + 50 })
	await expect(frame).toBeVisible()
	await expect(frame).toContainText('Maj + glisser : 1 moyen dans le cadre')
	await release(page)
	await expect(frame).toBeHidden()
	await expect(bar).toContainText('1 moyen sélectionné')
	// No pan, no box zoom: the markers sit where they were.
	expect(await centreOf(asset2Marker)).toEqual(two)

	// Around both, released on top of the first marker (up-left of the second): the
	// click that ends the drag lands on the map container then, and must not clear.
	const oneBox = await asset1Marker.boundingBox()
	if (!oneBox) throw new Error('marker not measurable')
	await shiftDrag(page, { x: two.x + 50, y: two.y + 50 }, { x: oneBox.x + 4, y: oneBox.y + 4 })
	expect(
		await page.evaluate(
			({ x, y }) => !!document.elementFromPoint(x, y)?.closest('[data-testid="asset-marker"]'),
			{ x: oneBox.x + 4, y: oneBox.y + 4 },
		),
	).toBe(true)
	await expect(frame).toContainText('2 moyens dans le cadre')
	await page.screenshot({
		path: '../../docs/design-refs/1539-coordination-moyens/impl/2206-cadre-sur-la-carte.png',
	})
	await release(page)
	await expect(bar).toContainText('2 moyens sélectionnés')
	expect(await centreOf(asset1Marker)).toEqual(one)
})
