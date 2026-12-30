import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

test.use({ locale: 'fr-FR' })
// The shared dev database holds over 100k Organisations from past runs: its full
// listing takes a while, so the Organisations list gets a long first wait.
test.setTimeout(300_000)
const SLOW_LIST = { timeout: 120_000 }

// A long name is cut in its cell: neither the page nor the table scrolls sideways.
async function expectNoSidewaysScroll(page: Page) {
	const overflows = await page.evaluate(() =>
		[document.documentElement, ...document.querySelectorAll('table')].map((element) => {
			const box = element instanceof HTMLTableElement ? element.parentElement : element
			return box ? box.scrollWidth - box.clientWidth : 0
		}),
	)
	expect(overflows.every((overflow) => overflow <= 0)).toBe(true)
}

// The state of an Organisation in its row and on its fiche, with a 60-character name.
// `loginAsNewUser` provisions its e2e user as an Instance Manager.
test('Administration d’instance : état et nom long d’une Organisation', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	const suffix = crypto.randomUUID().slice(0, 8)
	// 23 characters, then the random part of `createOrgAndEnter`: a 60-character name.
	const { orgName } = await createOrgAndEnter(page, `Ligue ${suffix} Plateaux`)
	expect(orgName).toHaveLength(60)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(`Trail ${suffix}`)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByRole('link', { name: `Trail ${suffix}`, exact: true })).toBeVisible()

	await page.goto('/instance-admin/organizations')
	await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
	await page.getByRole('searchbox', { name: 'Nom ou tag' }).fill(suffix)
	const orgRow = page.getByRole('row').filter({ hasText: orgName })
	// An Operation, never opened and without any Journal entry: « En sommeil ».
	await expect(orgRow).toContainText('En sommeil')
	await expect(orgRow.getByRole('img', { name: '1 membre' })).toBeVisible()
	// The state's rule is in a tooltip, reached with the keyboard.
	await orgRow.getByRole('button', { name: 'En sommeil' }).focus()
	await expect(page.getByRole('tooltip')).toBeVisible()
	await expectNoSidewaysScroll(page)
	await page.getByRole('link', { name: orgName }).click()

	// Fiche: its state and summary, its details. It does not say it is written to the
	// Registre d'instance.
	await expect(page.getByRole('heading', { name: orgName })).toBeVisible()
	await expect(page.locator('header').getByText('En sommeil')).toBeVisible()
	await expect(page.getByText(/^1 membre, 1 Opération\./)).toBeVisible()
	await expect(page.getByRole('region', { name: 'Informations' })).toContainText('Créée le')
	const fiche = page.getByRole('heading', { name: orgName }).locator('xpath=ancestor::section[1]')
	await expect(fiche.getByText(/Registre d.instance/)).toHaveCount(0)
	await expectNoSidewaysScroll(page)
})
