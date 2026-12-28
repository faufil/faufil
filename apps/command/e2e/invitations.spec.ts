import { type Page, expect, test } from '@playwright/test'

import { inviteToOperation } from './add-people-helpers'
import { lastEmailLinkFor } from './maildev'
import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser, signUpTestUser } from './test-helpers'

// Creates an Organization + Operation as a freshly-signed-up user (Operation Admin
// automatically) and leaves the page on the operation detail view.
async function createOperationAsAdmin(page: Page) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Invite Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Invite Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()

	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	return { opName }
}

async function inviteMember(
	page: Page,
	email: string,
	role: 'ADMIN' | 'EDITOR' | 'MEMBER' | 'OBSERVER',
) {
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	await page
		.getByRole('navigation', { name: 'Paramètres' })
		.getByRole('link', { name: 'Participants' })
		.click()
	await inviteToOperation(page, email, role)
	await page.getByRole('tab', { name: /Invitations et QR codes/ }).click()
	await expect(page.getByText(email)).toBeVisible()
	await expect(page.getByText('En attente', { exact: true })).toBeVisible()
}

async function loginAs(page: Page, email: string, password: string) {
	await page.getByLabel('Email').fill(email)
	// See test-helpers.ts's loginAsNewUser for why this is getByRole, not getByLabel.
	await page.getByRole('textbox', { name: 'Mot de passe' }).fill(password)
	await page.getByRole('button', { name: 'Se connecter' }).click()
}

test('an existing account accepts an invitation and gains the granted Operation Role', async ({
	page,
}) => {
	const { opName } = await createOperationAsAdmin(page)
	const invitee = await signUpTestUser()

	await inviteMember(page, invitee.email, 'EDITOR')

	const link = await lastEmailLinkFor(invitee.email)
	await page.goto(link)

	// Still logged in as the inviter (different email) — the page offers a
	// login link rather than auto-accepting.
	await page.getByRole('link', { name: 'Se connecter' }).click()
	await expect(page).toHaveURL(/\/login/)
	await loginAs(page, invitee.email, invitee.password)

	await expect(page.getByText(opName)).toBeVisible()
	await page.getByRole('button', { name: 'Accepter' }).click()
	await expect(page.getByText('Vous avez rejoint cette opération.')).toBeVisible()

	await page.getByRole('link', { name: 'Mes opérations' }).click()
	await expect(page.getByText(opName)).toBeVisible()
})

test('a brand-new email completes a shell account, logs in, and accepts', async ({ page }) => {
	const { opName } = await createOperationAsAdmin(page)
	const inviteeEmail = `e2e-shell-${crypto.randomUUID()}@example.test`

	await inviteMember(page, inviteeEmail, 'MEMBER')

	const link = await lastEmailLinkFor(inviteeEmail)
	await page.goto(link)

	await expect(page.getByLabel('Nom complet')).toBeVisible()
	await page.getByLabel('Nom complet').fill('Invité E2E')
	await page.getByLabel('Nouveau mot de passe').fill('correct-horse-battery-staple')
	await page.getByRole('button', { name: 'Activer mon compte' }).click()
	await expect(page.getByText('Votre compte est prêt.', { exact: false })).toBeVisible()

	await page.getByRole('link', { name: 'Se connecter' }).click()
	await expect(page).toHaveURL(/\/login/)
	await loginAs(page, inviteeEmail, 'correct-horse-battery-staple')

	await expect(page.getByText(opName)).toBeVisible()
	await page.getByRole('button', { name: 'Accepter' }).click()
	await expect(page.getByText('Vous avez rejoint cette opération.')).toBeVisible()
})

test('an invitee can decline an invitation', async ({ page }) => {
	await createOperationAsAdmin(page)
	const invitee = await signUpTestUser()

	await inviteMember(page, invitee.email, 'OBSERVER')

	const link = await lastEmailLinkFor(invitee.email)
	await page.goto(link)

	await page.getByRole('link', { name: 'Se connecter' }).click()
	await expect(page).toHaveURL(/\/login/)
	await loginAs(page, invitee.email, invitee.password)

	await page.getByRole('button', { name: 'Refuser' }).click()
	await expect(page.getByText('Vous avez refusé cette invitation.')).toBeVisible()
})

// "Annuler" asks first, removes the invitation from the tab, and the
// e-mailed link then says the invitation is no longer valid.
test('a coordinator cancels a pending invitation and its link stops working', async ({ page }) => {
	await createOperationAsAdmin(page)
	const inviteeEmail = `e2e-cancel-${crypto.randomUUID()}@example.test`

	await inviteMember(page, inviteeEmail, 'MEMBER')
	const link = await lastEmailLinkFor(inviteeEmail)

	await page.getByRole('tab', { name: /Invitations et QR codes/ }).click()
	await expect(page.getByText(inviteeEmail)).toBeVisible()
	await page.getByRole('button', { name: 'Annuler', exact: true }).click()
	const confirm = page.getByRole('alertdialog', { name: 'Annuler cette invitation ?' })
	await expect(confirm.getByText('Le lien reçu par e-mail ne marchera plus.')).toBeVisible()
	await confirm.getByRole('button', { name: "Annuler l'invitation" }).click()
	await expect(page.getByText(inviteeEmail)).toBeHidden()

	await page.goto(link)
	await expect(page.getByText("Cette invitation n'est plus valable.")).toBeVisible()
})
