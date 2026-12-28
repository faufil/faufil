import { type Page, expect } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'

// Creates an Organization and an Operation in it, and enters the Operation on its
// Pilotage tab. Shared by operation-tab-routes.spec.ts and real-links.spec.ts.
export async function createOperationAndEnter(page: Page) {
	const orgName = `E2E OpTabs Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', {
			name: orgName,
		})
		.click()

	const opName = `E2E OpTabs Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()

	// Bare /operations/$id redirects to the Coordination tab (route segment stays
	// `/equipes`: only the displayed label was renamed).
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	const operationId = new URL(page.url()).pathname.split('/')[2]
	return { opName, operationId }
}
