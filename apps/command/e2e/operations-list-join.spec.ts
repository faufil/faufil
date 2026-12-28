import { expect, test } from '@playwright/test'

import { lastEmailLinkFor } from './maildev'
import {
	createOrgAndEnter,
	inviteOrganizationMember,
	loginAsNewUser,
	logout,
	signUpTestUser,
} from './test-helpers'

// The Organization's list of Operations showed a link to every Operation,
// and opening one without an Operation Role ended on a FORBIDDEN. An Organization
// Admin without a role now joins it from the list, then it opens.

test('an Organization Admin without a role joins an Operation from the list, then it opens', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	const { organizationId } = await createOrgAndEnter(page, 'E2E Join Org')

	const opName = `E2E Join Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByRole('link', { name: opName, exact: true })).toBeVisible()

	const admin = await signUpTestUser()
	await page.getByRole('link', { name: 'Personnes' }).click()
	await inviteOrganizationMember(page, admin.email, 'ADMIN')

	await logout(page)
	await page.getByLabel('Email').fill(admin.email)
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(admin.password)
	await page.getByRole('button', { name: 'Se connecter' }).click()
	await expect(page).toHaveURL('/')
	await page.goto(await lastEmailLinkFor(admin.email))
	await page.getByRole('button', { name: 'Accepter' }).click()
	await expect(page.getByText('Vous avez rejoint cette organisation.')).toBeVisible()

	await page.goto(`/organizations/${organizationId}/operations`)
	const row = page.getByRole('row').filter({ hasText: opName })
	await expect(row.getByRole('button', { name: 'Rejoindre' })).toBeVisible()
	await expect(row.getByRole('link')).toHaveCount(0)

	await row.getByRole('button', { name: 'Rejoindre' }).click()
	const dialog = page.getByRole('dialog', { name: `Rejoindre ${opName}` })
	await dialog.getByRole('button', { name: "S'attribuer ce rôle" }).click()

	await expect(page).toHaveURL(/\/operations\/[^/]+/)
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await expect(page.getByText('Vous n’avez pas accès à cette opération')).toBeHidden()
})
