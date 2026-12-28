import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

test('logs in and lands on the Organizations page, then creates an organization', async ({
	page,
}) => {
	await loginAsNewUser(page)

	await expect(page).toHaveURL('/')
	await expect(page.getByRole('heading', { name: 'Organisations' })).toBeVisible()
	await expect(page.getByRole('button', { name: 'E2E Test User' })).toBeVisible()

	const orgName = `E2E Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)

	await expect(page.getByText(orgName)).toBeVisible()
})

test('theme toggle and language switcher both work', async ({ page }) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await expect(page.locator('html')).not.toHaveClass(/dark/)
	await page.getByRole('button', { name: 'E2E Test User' }).click()
	await page.getByRole('menuitem', { name: 'Mode sombre' }).click()
	await expect(page.locator('html')).toHaveClass(/dark/)
	await page.reload()
	await expect(page.locator('html')).toHaveClass(/dark/)

	await page.getByRole('button', { name: 'Langue' }).click()
	await page.getByRole('menuitem', { name: 'English' }).click()
	await expect(page.getByRole('heading', { name: 'Organizations' })).toBeVisible()
})
