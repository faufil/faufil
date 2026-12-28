import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// pre-testers audit findings E1/E2: a member of exactly one
// Organization landed on a dead-end one-item list (only the card's title was
// clickable, not the card that looked clickable), fronted by "Créer une
// organisation" as the primary action. Covers both the single- and
// multi-Organization cases the acceptance criteria call out.

async function createOrganization(page: import('@playwright/test').Page, name: string) {
	await createOrganizationInDialog(page, name)
	await expect(page.getByText(name)).toBeVisible()
	// The dialog's own overlay (`z-50`, above the card's `z-10` stretched Link)
	// briefly outlives the dialog closing during its exit animation — waiting for
	// it to fully unmount keeps a click just after creation from landing on it
	// instead of the card underneath.
	await expect(page.getByRole('dialog')).toBeHidden()
}

test('a member of exactly one Organization is redirected straight into it, skipping the list', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Landing ${crypto.randomUUID()}`
	await createOrganization(page, orgName)

	// Revisiting the root while still a member of exactly one Organization skips
	// the one-item list entirely — no dead-end card to click, straight in.
	await page.goto('/')
	await expect(page).toHaveURL(/\/organizations\/[^/]+\/operations$/)
})

test('a member of several Organizations sees the list; the whole card, not just the title, is clickable', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const firstName = `E2E Landing A ${crypto.randomUUID()}`
	await createOrganization(page, firstName)
	const secondName = `E2E Landing B ${crypto.randomUUID()}`
	await createOrganization(page, secondName)

	// Several Organizations ⇒ still the list, not a redirect.
	await expect(page).toHaveURL('/')
	await expect(page.getByText(firstName)).toBeVisible()
	await expect(page.getByText(secondName)).toBeVisible()

	const secondCard = page.locator('[data-slot="card"]').filter({ hasText: secondName })
	// The tag/role-badge row, below the title. Only the title text
	// itself used to be clickable, so a click here did nothing despite the card's
	// border/hover suggesting otherwise. `force: true` skips Playwright's
	// "receives events" actionability check, which would otherwise refuse the
	// click as intercepted by the stretched Link now covering this element —
	// that interception, and the resulting navigation, is exactly the fix.
	await secondCard.getByText('Aucune opération ouverte').click({ force: true })

	await expect(page).toHaveURL(/\/organizations\/[^/]+\/operations$/)
})
