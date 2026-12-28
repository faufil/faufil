import { type Page, expect, test } from '@playwright/test'

import { lastEmailHtmlFor, lastEmailLinkFor } from './maildev'
import { createOrganizationInDialog } from './organization-helpers'
import { inviteOrganizationMember, loginAsNewUser } from './test-helpers'

// Creates an Organization as a freshly-signed-up user (who becomes its Admin
// automatically) and leaves the page on its "Personnes" page —
// the invitation's card lives there (`members-panel.tsx`'s `PendingInvitationCard`).
async function createOrganizationAndGoToUsers(page: Page) {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Invite Cancel Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	await page.getByRole('link', { name: 'Personnes' }).click()
	await expect(page).toHaveURL(/\/people$/)
}

test('an Admin can cancel a pending invitation, and its link is dead afterwards', async ({
	page,
}) => {
	await createOrganizationAndGoToUsers(page)
	const inviteeEmail = `e2e-cancel-${crypto.randomUUID()}@example.test`

	await inviteOrganizationMember(page, inviteeEmail, 'MEMBER')

	const invitationCard = page.locator('[data-slot="card"]').filter({ hasText: inviteeEmail })
	// Both dates from the issue's acceptance criteria.
	await expect(invitationCard.getByText('Envoyée le', { exact: false })).toBeVisible()
	await expect(invitationCard.getByText('Expire le', { exact: false })).toBeVisible()

	const link = await lastEmailLinkFor(inviteeEmail)

	await invitationCard.getByRole('button', { name: "Annuler l'invitation" }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: "Annuler l'invitation" }).click()

	// The confirmation repeats the address in its title: wait for it to close first.
	await expect(page.getByRole('alertdialog')).toBeHidden()
	await expect(page.getByText(inviteeEmail)).toBeHidden()

	// The invitee's link no longer offers to join — the point of revoking it.
	await page.goto(link)
	await expect(page.getByText('Cette invitation a été annulée.')).toBeVisible()
})

// The web link stays the primary path, but an invitee who only opens
// the App Terrain shouldn't be left guessing that accepting from there is
// even possible; asserted alongside the pre-existing duration mention since
// both read from the same email.
test('the invitation email mentions its validity duration and the App Terrain as a second way to accept', async ({
	page,
}) => {
	await createOrganizationAndGoToUsers(page)
	const inviteeEmail = `e2e-duration-${crypto.randomUUID()}@example.test`

	await inviteOrganizationMember(page, inviteeEmail, 'MEMBER')

	const html = await lastEmailHtmlFor(inviteeEmail)
	expect(html).toContain('expire dans')
	expect(html).toContain('Faufil Terrain')
})
