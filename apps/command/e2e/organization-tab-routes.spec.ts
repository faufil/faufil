import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser, logout } from './test-helpers'

// The Organization workspace tabs are addressable URL segments.
// Verifies real navigation, beyond the typecheck: deep links, the bare-URL
// redirect, reload/back, and that a deep link survives a login round-trip.

test('each Organization tab is addressable; bare URL redirects to operations', async ({ page }) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const { organizationId } = await createOrgAndEnter(page, 'E2E OrgTabs')
	await expect(page.getByRole('button', { name: 'Créer une opération' })).toBeVisible()

	// Click a non-default tab → the URL carries its segment and the panel shows.
	await page.getByRole('link', { name: 'Balises' }).click()
	await expect(page).toHaveURL(`/organizations/${organizationId}/hardware/trackers`)
	await expect(page.getByRole('heading', { name: 'Balises' })).toBeVisible()

	// Browser back returns to the previous tab.
	await page.goBack()
	await expect(page).toHaveURL(`/organizations/${organizationId}/operations`)
	await expect(page.getByRole('button', { name: 'Créer une opération' })).toBeVisible()

	// Reload on a non-default tab keeps it.
	await page.goto(`/organizations/${organizationId}/settings`)
	await expect(page.getByRole('heading', { name: 'Identité' })).toBeVisible()
	await page.reload()
	await expect(page).toHaveURL(`/organizations/${organizationId}/identity`)
	await expect(page.getByRole('heading', { name: 'Identité' })).toBeVisible()

	// Bare URL → redirect to operations.
	await page.goto(`/organizations/${organizationId}`)
	await expect(page).toHaveURL(`/organizations/${organizationId}/operations`)
	await expect(page.getByRole('button', { name: 'Créer une opération' })).toBeVisible()
})

test('a deep link to a tab, opened unauthenticated, returns to that tab after login', async ({
	page,
}) => {
	const { email, password } = await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	const { organizationId } = await createOrgAndEnter(page, 'E2E OrgTabs')

	await logout(page)
	await expect(page).toHaveURL(/\/login/)

	const deepLink = `/organizations/${organizationId}/hardware/trackers`
	await page.goto(deepLink)
	// Unauthenticated → bounced to /login carrying the deep link as returnTo.
	await expect(page).toHaveURL(/\/login/)

	await page.getByLabel('Email').fill(email)
	// getByRole, not getByLabel — see test-helpers.ts's loginAsNewUser.
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(password)
	await page.getByRole('button', { name: 'Se connecter' }).click()

	await expect(page).toHaveURL(deepLink)
	await expect(page.getByRole('heading', { name: 'Balises' })).toBeVisible()
})
