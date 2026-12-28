import path from 'node:path'
import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser, mapCanvasPoint, pinMapViewport } from './test-helpers'

// One box per row, one tree. Captures are compared by hand
// against docs/design-refs/1514-calques-cartographie/renders/v2-arbre.png and
// v2-depuis-carte.png before the PR (see the PR body).
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'1514-calques-cartographie',
	'impl',
)

// The labels asserted below are the French ones.
test.use({ locale: 'fr-FR' })

async function clickAt(page: import('@playwright/test').Page, x: number, y: number) {
	const point = await mapCanvasPoint(page, x, y)
	await page.mouse.move(point.x, point.y, { steps: 5 })
	await page.mouse.click(point.x, point.y)
}

test('the Calques tab and the map window show the same tree, with one box per row', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Tree Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Tree Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()
	await expect(page.getByTestId('layer-draw-toolbar')).toBeVisible()

	// One Objet, so the tree has something to show.
	await page.getByRole('button', { name: 'Polygone' }).click()
	await clickAt(page, 400, 300)
	await clickAt(page, 560, 300)
	await clickAt(page, 560, 420)
	await clickAt(page, 400, 420)
	await page.keyboard.press('Enter')
	const sheet = page.getByTestId('layer-feature-sheet')
	await expect(sheet).toBeVisible({ timeout: 20_000 })
	await sheet.getByLabel('Nom').fill('Secteur Vernes ouest')
	await sheet.getByLabel('Description').click()
	await sheet.getByRole('button', { name: 'Calques' }).first().click()
	await expect(sheet).toBeHidden()

	// The tab: a box per row, shown by default.
	const box = page.getByRole('checkbox', { name: /Secteur Vernes ouest/ })
	await expect(box).toBeVisible()
	await expect(box).toBeChecked()
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v2-arbre.png') })

	// Unchecking is local: the row stays, the box clears.
	await box.click()
	await expect(box).not.toBeChecked()
	await box.click()
	await expect(box).toBeChecked()

	// From another tab, the map's Calques button opens the same tree in a window.
	await rail.getByRole('link', { name: /^Pilotage$/ }).click()
	const trigger = page.getByTestId('map-layers-trigger')
	// Off the Calques tab the button opens a window (no pressed state).
	await expect(trigger).not.toHaveAttribute('aria-pressed', /.*/)
	await trigger.click()
	const windowTree = page.getByTestId('map-layers-tree-section')
	await expect(windowTree).toBeVisible()
	await expect(windowTree.getByRole('checkbox', { name: /Secteur Vernes ouest/ })).toBeChecked()
	// Let the window finish fading in before the capture.
	await page.waitForTimeout(500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v2-depuis-carte.png') })
})
