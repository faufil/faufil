import { expect, test } from '@playwright/test'

import { inviteToOperation, openAddPeople } from './add-people-helpers'
import {
	createOperationAndGoToMembers,
	createOrgAndEnter,
	inviteOrganizationMember,
	loginAsNewUser,
} from './test-helpers'

test('creator becomes Operation Admin automatically, visible in the Membres list', async ({
	page,
}) => {
	const { email } = await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await createOrgAndEnter(page, 'E2E Members Org')
	const { settingsNav } = await createOperationAndGoToMembers(page, 'E2E Members Op')

	// Membres lives in the "Participants" sub-section of the Paramètres tab;
	// members are table rows.
	await expect(page.getByRole('heading', { name: 'Participants', exact: true })).toBeVisible()
	const memberRow = page.getByRole('row').filter({ hasText: email })
	await expect(memberRow).toBeVisible()
	await expect(memberRow.getByRole('button', { name: /, rôle de / })).toHaveText('Admin')
	// Can't remove yourself, even as Admin: your row has no ⋯ menu.
	await expect(memberRow.getByRole('button', { name: /^Actions pour / })).toHaveCount(0)

	// One « Ajouter des personnes » replaces « Ajouter un utilisateur » and
	// « Inviter ». An address invited from it lands in the Invitations tab, whose counter
	// follows without a reload.
	const oldButtons = page.getByRole('button', { name: /^(Inviter|Ajouter un utilisateur)$/ })
	await expect(oldButtons).toHaveCount(0)
	const invitationsTab = (count: number) =>
		page.getByRole('tab', { name: new RegExp(`^Invitations et QR codes\\s*${count}$`) })
	await expect(invitationsTab(0)).toBeVisible()
	await inviteToOperation(page, `e2e-op-invite-${crypto.randomUUID()}@example.test`, 'MEMBER')
	await expect(invitationsTab(1)).toBeVisible()

	// Team creation is enabled — Operation Role (Admin from creating the Operation),
	// not Organization Role, is what gates this now. The create control
	// lives in the Équipes sub-section.
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await expect(page.getByRole('button', { name: 'Créer une équipe' })).toBeEnabled()
})

// An Organization invitee who hasn't accepted yet has no `authMembers`
// row, so `organizationMember.list` never returns them. « Ajouter des
// personnes » still says their Organization invitation is pending.
test('a pending Organization invitee shows as such in « Ajouter des personnes »', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await createOrgAndEnter(page, 'E2E Pending Invite Org')

	await page.getByRole('link', { name: 'Personnes' }).click()
	const inviteeEmail = `e2e-pending-${crypto.randomUUID()}@example.test`
	await inviteOrganizationMember(page, inviteeEmail, 'MEMBER')

	await page.getByRole('link', { name: /^Opérations/ }).click()
	await createOperationAndGoToMembers(page, 'E2E Pending Invite Op')

	const window = await openAddPeople(page)
	await window.getByLabel('Nom ou adresses e-mail').fill(inviteeEmail)
	await expect(window.getByText(/^Invitation dans .+ en attente$/)).toBeVisible()
	await expect(window.getByRole('button', { name: `Inviter ${inviteeEmail}` })).toBeVisible()
})
