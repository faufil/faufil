import { type Page, expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// Under ~1 200 px the Paramètres content ran off the right edge, with no way to
// scroll to « Ajouter des personnes » or the role selectors. Every section must fit its
// column at each width; a table too wide scrolls inside its own frame.
const SECTIONS = [
	'vue-ensemble',
	'general',
	'zone',
	'participants',
	'moyens',
	'autorisations',
	'securite',
	'types-moyens',
	'types-poi',
	'types-zones',
]
const WIDTHS = [1280, 1100, 1024, 768] // below 768 px, the phone layout has no menu

async function createOperation(page: Page): Promise<string> {
	const orgName = `E2E Narrow Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(`E2E Narrow Op ${crypto.randomUUID()}`)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: /^E2E Narrow Op/ }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2] as string
}

// The section column (the nav's sibling) must end inside the window, and its content
// must not be wider than the column: either way something would be cut off.
async function columnOverflow(page: Page): Promise<number> {
	return page
		.getByRole('navigation', { name: 'Paramètres' })
		.locator('xpath=following-sibling::div[1]')
		.evaluate((column) =>
			Math.max(
				column.scrollWidth - column.clientWidth,
				column.getBoundingClientRect().right - window.innerWidth,
			),
		)
}

test('every Paramètres section fits the window from 1 280 down to 768 px', async ({ page }) => {
	// About 50 page loads: three times the usual time (a busy CI machine).
	test.slow()
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const operationId = await createOperation(page)

	await page.goto(`/operations/${operationId}/parametres/participants`)
	const nav = page.getByRole('navigation', { name: 'Paramètres' })
	// 1 440 px is unchanged: the menu keeps its labels and its width.
	await expect(nav.getByText('Participants', { exact: true })).toBeVisible()
	expect((await nav.boundingBox())?.width).toBeCloseTo(236, 0)

	for (const width of WIDTHS) {
		await page.setViewportSize({ width, height: 900 })
		for (const section of SECTIONS) {
			await page.goto(`/operations/${operationId}/parametres/${section}`)
			await expect(nav.locator('[aria-current="page"]')).toBeVisible({ timeout: 15_000 })
			await expect
				.poll(() => columnOverflow(page), { message: `${section} at ${width} px` })
				.toBeLessThanOrEqual(1)
		}

		await page.goto(`/operations/${operationId}/parametres/participants`)
		const addPeople = page.getByRole('button', { name: 'Ajouter des personnes' })
		await expect(addPeople).toBeInViewport({ ratio: 1 })
		await expect(page.getByRole('table')).toBeVisible()
	}

	// 768 px, the narrowest desktop width: the menu shrinks to its icons, the section has room.
	expect((await nav.boundingBox())?.width ?? 0).toBeLessThanOrEqual(64)
	await expect(nav.getByRole('link', { name: 'Participants' })).toBeVisible()
})
