import { expect, test } from '@playwright/test'

import { createOperationAndEnter } from './operation-tab-helpers'
import { loginAsNewUser, logout } from './test-helpers'

// The Operation workspace tabs are addressable URL segments.
// Verifies real navigation, beyond the typecheck: deep links, the bare-URL
// redirect, reload/back, that the camera search params survive a tab change
// (user story 7), and that a deep link survives a login round-trip.

test('each Operation tab is addressable; bare URL redirects to equipes; highlight follows the route', async ({
	page,
}) => {
	await loginAsNewUser(page)
	const { operationId } = await createOperationAndEnter(page)

	// The map layout is mounted on a map tab; the rail highlight is the route's.
	await expect(page.locator('.maplibregl-map')).toBeVisible()
	await expect(page.getByRole('link', { name: /^Pilotage$/ })).toHaveAttribute(
		'aria-current',
		'page',
	)

	// Click a non-default tab → the URL carries its segment and the highlight moves.
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await expect(page).toHaveURL(`/operations/${operationId}/poi`)
	await expect(page.getByRole('link', { name: /^Points d'intérêt$/ })).toHaveAttribute(
		'aria-current',
		'page',
	)
	await expect(page.getByRole('link', { name: /^Pilotage$/ })).not.toHaveAttribute('aria-current')

	// Browser back returns to the previous tab.
	await page.goBack()
	await expect(page).toHaveURL(`/operations/${operationId}/equipes`)

	// Direct open of the Paramètres tab shows its panel (no map). The bare parametres
	// URL redirects to its default sub-section (vue-ensemble), and reload keeps it.
	await page.goto(`/operations/${operationId}/parametres`)
	await expect(page).toHaveURL(`/operations/${operationId}/parametres/vue-ensemble`)
	await expect(page.getByRole('navigation', { name: 'Paramètres' })).toBeVisible()
	await expect(page.locator('.maplibregl-map')).toHaveCount(0)
	await page.reload()
	await expect(page).toHaveURL(`/operations/${operationId}/parametres/vue-ensemble`)
	await expect(page.getByRole('navigation', { name: 'Paramètres' })).toBeVisible()

	// Bare URL → redirect to equipes.
	await page.goto(`/operations/${operationId}`)
	await expect(page).toHaveURL(`/operations/${operationId}/equipes`)
})

test('camera search params survive a tab change', async ({ page }) => {
	await loginAsNewUser(page)
	const { operationId } = await createOperationAndEnter(page)

	// Seed a camera position via the URL. The map may normalize it on load, so
	// capture whatever it settles on, then assert a tab change carries it forward
	// unchanged — that (not the exact seed) is user story 7.
	await page.goto(`/operations/${operationId}/equipes?lat=48.85&lon=2.35&zoom=12`)
	await expect(page.locator('.maplibregl-map')).toBeVisible()
	const before = new URL(page.url()).searchParams
	expect(before.get('lat')).not.toBeNull()
	expect(before.get('zoom')).not.toBeNull()

	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await expect(page).toHaveURL(/\/operations\/[^/]+\/poi(\?|$)/)
	const after = new URL(page.url()).searchParams
	expect(after.get('lat')).toBe(before.get('lat'))
	expect(after.get('lon')).toBe(before.get('lon'))
	expect(after.get('zoom')).toBe(before.get('zoom'))
})

test('a deep link to a tab, opened unauthenticated, returns to that tab after login', async ({
	page,
}) => {
	const { email, password } = await loginAsNewUser(page)
	const { operationId } = await createOperationAndEnter(page)

	await logout(page)
	await expect(page).toHaveURL(/\/login/)

	const deepLink = `/operations/${operationId}/journal`
	await page.goto(deepLink)
	await expect(page).toHaveURL(/\/login/)

	await page.getByLabel('Email').fill(email)
	// getByRole, not getByLabel — see test-helpers.ts's loginAsNewUser.
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(password)
	await page.getByRole('button', { name: 'Se connecter' }).click()

	await expect(page).toHaveURL(deepLink)
	await expect(page.getByRole('link', { name: /^Journal$/ })).toHaveAttribute(
		'aria-current',
		'page',
	)
})
