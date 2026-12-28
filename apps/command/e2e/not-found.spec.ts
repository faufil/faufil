import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// An unmatched URL used to render TanStack Router's default "Not
// Found" (raw, unstyled, English) around the app's own chrome. A single
// component now covers both the router-level case (no route matches) and the
// data-level case (a route matches but the Organization/Operation it looks up
// no longer exists) — see route-not-found.tsx.

test('an unmatched URL under an existing Organization shows the French not-found page, with a link back to it', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const { orgName, organizationId } = await createOrgAndEnter(page, 'E2E NotFound')

	await page.goto(`/organizations/${organizationId}/this-route-does-not-exist`)

	// The Organization chrome (sidebar/header) around it still renders — only the
	// unmatched segment is replaced — which is exactly the abrupt contrast the
	// issue reported.
	await expect(page.getByText('Page introuvable')).toBeVisible()
	await expect(page.getByText('Cette page n’existe pas, ou plus.')).toBeVisible()
	await expect(page.getByLabel("Fil d'Ariane").getByText(orgName)).toBeVisible()

	// A sub-path 404 links back to *this* Organization, not the full list — see
	// OrganizationSubRouteNotFound in router.tsx.
	await page.getByRole('link', { name: 'Retour à l’organisation' }).click()
	await expect(page).toHaveURL(`/organizations/${organizationId}/operations`)
})

test('a totally unmatched URL shows the not-found page with a link back to the organizations list', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/this-route-does-not-exist-anywhere')

	await expect(page.getByText('Page introuvable')).toBeVisible()
	await page.getByRole('link', { name: 'Retour aux organisations' }).click()
	await expect(page).toHaveURL('/')
})

test('a deleted-Organization id shows the same not-found page as an unmatched URL', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/organizations/00000000-0000-0000-0000-000000000000')

	await expect(page.getByText('Page introuvable')).toBeVisible()
	await page.getByRole('link', { name: 'Retour aux organisations' }).click()
	await expect(page).toHaveURL('/')
})

test('a deleted-Operation id shows the same not-found page as an unmatched URL', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/operations/00000000-0000-0000-0000-000000000000')

	await expect(page.getByText('Page introuvable')).toBeVisible()
	await page.getByRole('link', { name: 'Retour aux organisations' }).click()
	await expect(page).toHaveURL('/')
})
