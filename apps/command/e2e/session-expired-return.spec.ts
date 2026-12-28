import { expect, test } from '@playwright/test'

import { createOperationAndGoToMembers, createOrgAndEnter, loginAsNewUser } from './test-helpers'

// A session that expires on an Operation page: the next failed query sends
// to the login page, and signing in again comes back to that page, query included.
// Before, `returnTo` carried the full address and the login landed on `/http:/…`.
test('after a session expired on an Operation page, login returns to that page', async ({
	page,
}) => {
	const { email, password } = await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await createOrgAndEnter(page, 'E2E SessionExpired')
	await createOperationAndGoToMembers(page, 'E2E SessionExpired Op')

	const operationId = new URL(page.url()).pathname.split('/')[2]
	await page.goto(`/operations/${operationId}/equipes?lat=48.85&lon=2.35&zoom=12`)
	await expect(page.locator('.maplibregl-map')).toBeVisible()
	// The map may normalize the camera on load: the page is wherever it settles.
	await expect(page).toHaveURL(/zoom=/)
	const operationPage = page.url()
	expect(new URL(operationPage).searchParams.get('zoom')).not.toBeNull()

	// The session expires: the cookie is gone, the next query is refused.
	await page.context().clearCookies()
	await page.evaluate(() => {
		Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
		window.dispatchEvent(new Event('visibilitychange'))
	})
	await expect(page).toHaveURL(/\/login\?/)
	expect(new URL(page.url()).searchParams.get('returnTo')).toBe(
		new URL(operationPage).pathname + new URL(operationPage).search,
	)

	await page.getByLabel('Email').fill(email)
	// getByRole, not getByLabel: see test-helpers.ts's loginAsNewUser.
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(password)
	await page.getByRole('button', { name: 'Se connecter' }).click()

	await expect(page).toHaveURL(operationPage)
	await expect(page.locator('.maplibregl-map')).toBeVisible()
})
