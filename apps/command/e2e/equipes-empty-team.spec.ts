import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// A Team with zero Moyens rendered as a bare padded rectangle with no
// content at all, which read as a stuck loading skeleton rather than a
// resolved "this team is empty" state. This proves the Coordination panel now
// shows an explicit empty-state message instead.
test('a team with no Moyen shows an explicit empty state, not a stuck skeleton', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Empty Team Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName, `ET-${crypto.randomUUID().slice(0, 8)}`)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Empty Team Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()

	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const teamName = `E2E Empty Team ${crypto.randomUUID()}`

	// Créer une équipe sans jamais lui affecter de Moyen.
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	const railNav = page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer une équipe' }).click()
	await page.getByLabel('Nom').fill(teamName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une équipe' }).click()
	await expect(page.getByText(teamName)).toBeVisible()

	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	await page.getByRole('button', { name: 'Modifier' }).click()
	const teamBox = page.getByTestId('team-box').filter({ hasText: teamName })
	await expect(teamBox).toBeVisible()
	await expect(teamBox.getByText('Aucun moyen dans cette équipe')).toBeVisible()
	await expect(teamBox.getByTestId('asset-row')).toHaveCount(0)
})
