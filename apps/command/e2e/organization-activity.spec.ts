import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// The Activity chosen in « Créer une organisation » gives the Organization its Types.
test('an Organization created with « Secours en montagne » starts with its POI types', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)

	const orgName = `E2E Activity Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName, undefined, 'Secours en montagne')
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	await expect(page).toHaveURL(/\/organizations\/[^/]+\/operations$/)
	const organizationId = new URL(page.url()).pathname.split('/')[2]

	await page.goto(`/organizations/${organizationId}/models/poi-types`)
	for (const name of ['Victime', 'Dernier point vu', 'Aire d’hélicoptère', 'Matériel déposé']) {
		await expect(page.getByText(name, { exact: true })).toBeVisible()
	}
	await expect(page.getByText('Point de rassemblement', { exact: true })).toHaveCount(0)
})
