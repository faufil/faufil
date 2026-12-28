import { type Page, expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// The Paramètres tab's sub-sections are addressable URL segments.
// Verifies real navigation: the bare-parametres redirect, deep links, reload,
// router-derived sub-nav highlight, and camera search-param survival.

async function createOperationAndEnter(page: Page) {
	const orgName = `E2E ParamTabs Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()

	const opName = `E2E ParamTabs Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

// The settings sub-nav lives in the "Paramètres" sidebar (scoped so its
// "Équipes"/"Moyens" entries don't collide with the icon rail's tabs).
const settingsNav = (page: Page) => page.getByRole('navigation', { name: 'Paramètres' })

test('each Paramètres sub-section is addressable; bare parametres redirects to the overview', async ({
	page,
}) => {
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)

	// Bare parametres → Vue d'ensemble (default sub-section).
	await page.goto(`/operations/${operationId}/parametres`)
	await expect(page).toHaveURL(`/operations/${operationId}/parametres/vue-ensemble`)
	await expect(page.getByRole('heading', { name: 'À régler' })).toBeVisible()
	const entry = (name: string) => settingsNav(page).getByRole('link', { name })
	await expect(entry('Vue d’ensemble')).toHaveAttribute('aria-current', 'page')

	// Click a non-default sub-section → URL segment + highlight move, panel shows.
	await entry('Types de POI').click()
	await expect(page).toHaveURL(`/operations/${operationId}/parametres/types-poi`)
	await expect(page.getByRole('heading', { name: 'Types de POI', level: 1 })).toBeVisible()
	await expect(entry('Types de POI')).toHaveAttribute('aria-current', 'page')
	await expect(entry('Vue d’ensemble')).not.toHaveAttribute('aria-current')

	// Reload on a non-default sub-section keeps it.
	await page.reload()
	await expect(page).toHaveURL(`/operations/${operationId}/parametres/types-poi`)
	await expect(page.getByRole('heading', { name: 'Types de POI', level: 1 })).toBeVisible()

	// A pre-regroup address lands on the closest new section.
	await page.goto(`/operations/${operationId}/parametres/membres`)
	await expect(page).toHaveURL(`/operations/${operationId}/parametres/participants`)
	await expect(page.getByRole('heading', { name: 'Participants', level: 1 })).toBeVisible()
})

test('camera search params survive a sub-section change', async ({ page }) => {
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)

	await page.goto(`/operations/${operationId}/parametres/general?lat=48.85&lon=2.35&zoom=12`)
	await expect(page.getByRole('heading', { name: 'Général', level: 1 })).toBeVisible()
	const before = new URL(page.url()).searchParams
	expect(before.get('lat')).not.toBeNull()

	await settingsNav(page).getByRole('link', { name: 'Zone et itinéraires' }).click()
	await expect(page).toHaveURL(/\/parametres\/zone(\?|$)/)
	const after = new URL(page.url()).searchParams
	expect(after.get('lat')).toBe(before.get('lat'))
	expect(after.get('lon')).toBe(before.get('lon'))
	expect(after.get('zoom')).toBe(before.get('zoom'))
})
