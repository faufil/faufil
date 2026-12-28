import { type Page, expect, test } from '@playwright/test'

import { assetMarkerNamed, clickRowAction } from './asset-row-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import {
	clickCreatePoiButton,
	createAsset,
	dragMarkerAwaitingConfirmation,
	loginAsNewUser,
	pinMapViewport,
} from './test-helpers'

// A Moyen and a POI (or two Moyens) placed at the exact same spot must both
// stay individually visible, hoverable and clickable — permanently fanned apart, no prior
// click, no collapsed count badge. As elsewhere, compare marker
// CENTRES, never a raw edge, since a freshly placed marker briefly renders larger.
function centerOf(box: { x: number; y: number; width: number; height: number }): {
	x: number
	y: number
} {
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function boxOf(locator: {
	boundingBox: () => Promise<null | {
		x: number
		y: number
		width: number
		height: number
	}>
}) {
	const box = await locator.boundingBox()
	if (!box) throw new Error('marker not measurable')
	return box
}

type Point = { x: number; y: number }
type LngLat = { lng: number; lat: number }
type MapHandle = {
	unproject: (at: [number, number]) => LngLat
	project: (at: [number, number]) => Point
}

// The operation map (exposed by e2e-map-handle.ts), between page pixels and coordinates.
// A reload frames the map on the Moyens, so pixels alone don't survive one.
function operationMap(page: Page) {
	return page.locator('.maplibregl-map').first()
}

async function coordinateAt(page: Page, at: Point): Promise<LngLat> {
	const map = operationMap(page)
	const box = await boxOf(map)
	return map.evaluate(
		(el, xy) => (el as unknown as { __maplibre: MapHandle }).__maplibre.unproject(xy),
		[at.x - box.x, at.y - box.y] as [number, number],
	)
}

async function pixelOf(page: Page, at: LngLat): Promise<Point> {
	const map = operationMap(page)
	const box = await boxOf(map)
	const xy = await map.evaluate(
		(el, lngLat) => (el as unknown as { __maplibre: MapHandle }).__maplibre.project(lngLat),
		[at.lng, at.lat] as [number, number],
	)
	return { x: box.x + xy.x, y: box.y + xy.y }
}

async function setUpOperation(page: Page): Promise<void> {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Collision Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()
	await page.getByRole('link', { name: orgName }).click()

	const opName = `E2E Collision Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	// Same reason as map-drag-confirm.spec.ts: the auto-framing on the first Moyen of a
	// fresh Operation would otherwise move the camera between placements/measurements.
	await pinMapViewport(page)
}

test('un Moyen et un POI co-localisés restent tous deux visibles, sans badge de compte ni clic préalable', async ({
	page,
}) => {
	await setUpOperation(page)

	const teamName = `E2E Collision Team ${crypto.randomUUID()}`
	const assetName = `E2E Collision Asset ${crypto.randomUUID()}`
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	const railNav = page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })

	await page.getByRole('link', { name: /^Paramètres$/ }).click()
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

	// A POI placed at the same, still-pinned viewport center lands exactly on the Moyen.
	const poiName = `E2E Collision POI ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await clickCreatePoiButton(page)
	const poiDialog = page.getByRole('dialog')
	await poiDialog.getByLabel('Nom').fill(poiName)
	await poiDialog.getByRole('button', { name: 'Enregistrer' }).click()
	const poiMarker = page.getByTestId('poi-marker').filter({ hasText: poiName })

	// Both fully visible — this alone would fail on `main`, where the POI (rendered after
	// the Moyen in DOM order) sits fully hidden under the Moyen's marker and is neither
	// hoverable nor clickable, exactly the reported bug.
	await expect(assetMarker).toBeVisible()
	await expect(poiMarker).toBeVisible()

	// No prior click needed, and no collapsed-pile affordance exists to click even if one
	// were tempted to (decision 2 — the count badge is gone from the code, not dormant).
	await expect(page.getByTestId('asset-cluster-indicator')).toHaveCount(0)

	// Permanently fanned apart: two markers that were placed at the identical coordinate
	// now render at visibly different screen positions.
	const assetCenter = centerOf(await boxOf(assetMarker))
	const poiCenter = centerOf(await boxOf(poiMarker))
	const separation = Math.hypot(assetCenter.x - poiCenter.x, assetCenter.y - poiCenter.y)
	expect(separation).toBeGreaterThan(10)
	// The smallest radius that suffices: for a 2-member pile at the
	// 30px collision threshold, R = 30 / (2·sin(π/2)) = 15px, so the two markers are 30px
	// apart end to end — nowhere near the old fixed 50px ring radius.
	expect(separation).toBeLessThan(45)

	// Both individually clickable (right-click opens each one's own context menu) — proof
	// the POI is actually reachable, beyond being painted on top.
	await poiMarker.click({ button: 'right' })
	const poiMenu = page.getByTestId('poi-context-menu')
	await expect(poiMenu).toBeVisible()
	await expect(poiMenu.getByRole('button', { name: 'Modifier' })).toBeVisible()
	await page.keyboard.press('Escape')
})

test("déplacer un Moyen décalé (fan-out permanent) écrit la position sous le curseur, pas une position faussée par le décalage d'affichage", async ({
	page,
}) => {
	await setUpOperation(page)

	const teamName = `E2E Collision Team ${crypto.randomUUID()}`
	const asset1Name = `E2E Collision Asset A ${crypto.randomUUID()}`
	const asset2Name = `E2E Collision Asset B ${crypto.randomUUID()}`
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	const railNav = page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })

	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer une équipe' }).click()
	await page.getByLabel('Nom').fill(teamName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une équipe' }).click()
	await expect(page.getByText(teamName)).toBeVisible()

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await createAsset(page, asset1Name)
	await createAsset(page, asset2Name)

	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	// Both placed at the identical, pinned viewport center — a colliding pile of two.
	for (const name of [asset1Name, asset2Name]) {
		const row = page.locator('[data-testid="asset-row"]').filter({ hasText: name })
		await clickRowAction(row, 'Placer sur la carte')
	}

	const marker1 = assetMarkerNamed(page, asset1Name)
	const marker2 = assetMarkerNamed(page, asset2Name)
	await expect(marker1).toBeVisible()
	await expect(marker2).toBeVisible()

	// The true (un-offset) anchor both markers were placed at — recovered as the midpoint
	// of the two fanned-out markers, which is exactly where they'd sit without the display
	// offset (the fan-out ring is symmetric around the real anchor).
	const box1 = await boxOf(marker1)
	const box2 = await boxOf(marker2)
	const center1 = centerOf(box1)
	const center2 = centerOf(box2)
	const trueAnchor = { x: (center1.x + center2.x) / 2, y: (center1.y + center2.y) / 2 }

	const dx = 150
	const dy = -80
	const target = await coordinateAt(page, { x: trueAnchor.x + dx, y: trueAnchor.y + dy })
	await dragMarkerAwaitingConfirmation(page, marker1, dx, dy)
	await page.getByRole('button', { name: 'Confirmer' }).click()
	await expect(page.getByRole('button', { name: 'Confirmer' })).toBeHidden()

	// Reload: dragged 150px away, marker1 is now far outside the collision threshold and
	// renders alone — at its own real coordinate, no offset, no leader line.
	await page.reload()
	await page.getByRole('link', { name: /^Pilotage$/ }).click()
	const reloadedMarker1 = assetMarkerNamed(page, asset1Name)
	await expect(reloadedMarker1).toBeVisible()
	const reloadedCenter1 = centerOf(await boxOf(reloadedMarker1))

	// The persisted position must reflect the true anchor translated
	// by exactly the mouse's own pixel delta, never additionally skewed by the render-time
	// spiderfy offset the marker started the drag with. A regression that (wrongly) tried
	// to "correct" for the offset a second time would land ~15-30px off this expectation.
	const expected = await pixelOf(page, target)
	expect(Math.abs(reloadedCenter1.x - expected.x)).toBeLessThan(20)
	expect(Math.abs(reloadedCenter1.y - expected.y)).toBeLessThan(20)
})
