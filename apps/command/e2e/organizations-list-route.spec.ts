import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// `/` redirects a single-Organization member straight in, so the list
// (and its "create" action) needs a route of its own that never redirects.
test('a member of exactly one Organization can still open the list at /organizations', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Landing List ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByRole('dialog')).toBeHidden()

	await page.goto('/')
	await expect(page).toHaveURL(/\/organizations\/[^/]+\/operations$/)

	await page.goto('/organizations')
	await expect(page).toHaveURL('/organizations')
	await expect(page.getByText(orgName)).toBeVisible()
	await expect(page.getByRole('button', { name: 'Créer une organisation' })).toBeVisible()
})
