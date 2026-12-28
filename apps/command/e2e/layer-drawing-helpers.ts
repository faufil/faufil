import { type Page, expect } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser, mapCanvasPoint, pinMapViewport } from './test-helpers'

// A fresh Organization and Operation, opened on the Calques tab with its drawing toolbar.
export async function enterOperation(page: Page) {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Draw Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Draw Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()
	await expect(page.getByTestId('layer-draw-toolbar')).toBeVisible()
}

export async function clickAt(page: Page, x: number, y: number) {
	const point = await mapCanvasPoint(page, x, y)
	await page.mouse.move(point.x, point.y, { steps: 5 })
	await page.mouse.click(point.x, point.y)
}
