import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// The Organization's Personnes page: one row per account, with the number of
// the Organization's Operations the person takes part in.
test('the Personnes page counts the Operations a person takes part in', async ({ page }) => {
	const { email } = await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await createOrgAndEnter(page, 'E2E People Org')

	const opName = `E2E People Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByRole('link', { name: opName, exact: true })).toBeVisible()

	await page.getByRole('link', { name: 'Personnes' }).click()
	await expect(page.getByRole('heading', { name: 'Personnes', exact: true })).toBeVisible()
	const row = page.getByRole('row').filter({ hasText: email })
	await expect(row.getByText('1 opération')).toBeVisible()
	await expect(row.getByLabel(/, changer le rôle de /)).toHaveValue('ADMIN')
})
