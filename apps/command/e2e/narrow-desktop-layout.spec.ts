import { type Page, expect, test } from '@playwright/test'

import { psql } from './psql'
import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// Between 768 and 1280 px, menu expanded or collapsed: Messages folds the map when it
// can't fit beside the conversation, and the Consommation table keeps « Espace » in its frame.
const WIDTHS = [768, 1024, 1100, 1280] as const
const RAILS = [true, false] as const

async function setRail(page: Page, expanded: boolean) {
	await page.evaluate(
		(value) => localStorage.setItem('faufil-rail-expanded', value),
		String(expanded),
	)
}

// Every box inside `root` ends within the window.
async function rightmostEdge(page: Page, selector: string): Promise<number> {
	return page.locator(selector).evaluate((root) => {
		let right = root.getBoundingClientRect().right
		for (const el of root.querySelectorAll('*')) {
			const box = el.getBoundingClientRect()
			if (box.width > 0 && box.height > 0) right = Math.max(right, box.right)
		}
		return right
	})
}

// The page ends within the window; the map's buttons too when it shows, else it is fully covered.
async function checkMessagesAt(page: Page, width: number, expanded: boolean) {
	await expect(page.getByPlaceholder(/Message à/)).toBeVisible()
	const label = `${width} px, menu ${expanded ? 'déplié' : 'replié'}`
	expect(await rightmostEdge(page, '#main-content'), label).toBeLessThanOrEqual(width)
	const mapShown = (await page.getByRole('separator').count()) > 0
	// 1106 px of row fit the three columns: 1280 menu collapsed and 1440 do.
	expect(mapShown, label).toBe(width - (expanded ? 224 : 56) >= 1106)
	if (mapShown) {
		const box = await page.locator('.maplibregl-ctrl-zoom-in').boundingBox()
		expect(box, label).not.toBeNull()
		expect((box?.x ?? 0) + (box?.width ?? 0), label).toBeLessThanOrEqual(width)
	} else {
		const searchButton = page.getByRole('button', { name: 'Rechercher sur la carte' })
		const covered = await searchButton.evaluate((button) => {
			const { x, y, width: w, height: h } = button.getBoundingClientRect()
			return !button.contains(document.elementFromPoint(x + w / 2, y + h / 2))
		})
		expect(covered, label).toBe(true)
	}
	if (process.env.CAPTURE_2699) {
		await page.screenshot({ path: `test-results/2699-messages-${width}-${expanded}.png` })
	}
}

test('Messages: no horizontal overflow from 768 to 1280 px, map buttons on screen when shown', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `Largeurs ${crypto.randomUUID().slice(0, 8)}`)
	const opName = `Messages étroits ${crypto.randomUUID().slice(0, 8)}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	const messagesUrl = `${new URL(page.url()).pathname.replace(/\/[^/]+$/, '')}/messages`

	for (const expanded of RAILS) {
		await setRail(page, expanded)
		for (const width of [...WIDTHS, 1440]) {
			await page.setViewportSize({ width, height: 900 })
			await page.goto(messagesUrl)
			await checkMessagesAt(page, width, expanded)
		}
	}

	// A width chosen with the handle comes back when the window widens again.
	await setRail(page, true)
	await page.setViewportSize({ width: 1920, height: 900 })
	await page.goto(messagesUrl)
	const handle = page.getByRole('separator')
	await handle.focus()
	for (let i = 0; i < 5; i++) await handle.press('ArrowRight')
	const conversation = page.locator('[role=separator]').locator('xpath=preceding-sibling::div[1]')
	const chosen = (await conversation.boundingBox())?.width
	await page.setViewportSize({ width: 1100, height: 900 })
	await expect(page.getByRole('separator')).toHaveCount(0)
	await page.setViewportSize({ width: 1920, height: 900 })
	await expect(page.getByRole('separator')).toHaveCount(1)
	expect((await conversation.boundingBox())?.width).toBe(chosen)
})

test('Consommation: « Espace » stays visible in the table frame from 768 to 1280 px', async ({
	page,
}) => {
	await loginAsNewUser(page)
	const { organizationId } = await createOrgAndEnter(
		page,
		`Conso ${crypto.randomUUID().slice(0, 8)}`,
	)
	await page.goto(`/organizations/${organizationId}/operations`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill('Veille crue du Rhône')
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByRole('link', { name: 'Veille crue du Rhône', exact: true })).toBeVisible()
	const operationId = psql(
		`select id from operations where owning_organization_id = '${organizationId}' limit 1`,
	)
	// A stored photo, so « Espace » carries its figure and its bar, as on a real Organisation.
	psql(`insert into message_attachments (id, operation_id, target_type, mime_type, size)
		values ('${crypto.randomUUID()}', '${operationId}', 'operation', 'image/webp', ${214 * 1024 * 1024});`)

	for (const width of [...WIDTHS, 1440]) {
		await page.setViewportSize({ width, height: 900 })
		await page.goto(`/organizations/${organizationId}/consumption`)
		const space = page.getByRole('columnheader', { name: 'Espace' })
		await expect(page.getByRole('row', { name: /Veille crue du Rhône/ })).toContainText('214 Mo')
		const frame = await page.getByRole('table').locator('xpath=..').boundingBox()
		const header = await space.boundingBox()
		const cell = await page.getByRole('cell', { name: /214 Mo/ }).boundingBox()
		const frameRight = (frame?.x ?? 0) + (frame?.width ?? 0)
		expect(frameRight, `${width} px`).toBeLessThanOrEqual(width)
		for (const box of [header, cell]) {
			expect((box?.x ?? 0) + (box?.width ?? 0), `${width} px`).toBeLessThanOrEqual(frameRight + 1)
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width} px`).toBe(
			width,
		)
		if (process.env.CAPTURE_2699)
			await page.screenshot({ path: `test-results/2699-conso-${width}.png` })
	}
})
