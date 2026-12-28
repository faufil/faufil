import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// "Ajouter un moyen" clicked from a Team's own box in Coordination edit
// mode used to open "Créer un moyen" with "Équipe" defaulted to "Aucune équipe":
// the button's position said "add to this Team", but the Moyen it created landed
// in "SANS ÉQUIPE" instead, forcing the operator to move it by hand afterward.
test('adding a Moyen from a Team box pre-selects that Team; elsewhere it still defaults to none', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Team Preselect Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName, `TPS-${crypto.randomUUID().slice(0, 8)}`)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Team Preselect Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()

	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const teamName = `E2E Team Preselect ${crypto.randomUUID()}`

	// Team/Moyen creation lives in the Paramètres tab's sub-sections (scoped by its
	// "Paramètres" name); the icon rail (scoped by its unique "Paramètres"
	// tab) carries the operational Coordination tab used below.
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

	// Criterion 3 — a creation launched outside any Team's context (the flat
	// "Créer un moyen" in Paramètres → Moyens, unaffected by this ticket) still
	// keeps the plain "Aucune équipe" default.
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer un moyen' }).click()
	const flatDialog = page.getByRole('dialog')
	await expect(flatDialog).toBeVisible()
	await expect(flatDialog.getByLabel('Équipe')).toHaveValue('')
	await page.keyboard.press('Escape')
	await expect(flatDialog).toBeHidden()

	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	// The Team boxes' own "Ajouter un moyen" trigger only exists in edit mode.
	// Entered via the labelled "Modifier" button.
	await page.getByRole('button', { name: 'Modifier' }).filter({ hasText: 'Modifier' }).click()

	const teamBox = page.getByTestId('team-box').filter({ hasText: teamName })
	await expect(teamBox).toBeVisible()

	await teamBox.getByRole('button', { name: 'Ajouter un moyen' }).click()

	const dialog = page.getByRole('dialog')
	await expect(dialog).toBeVisible()

	// Criterion 1/4 — pre-selected to this Team, not "Aucune équipe", and the
	// field stays a plain editable select (not disabled/readonly).
	const teamSelect = dialog.getByLabel('Équipe')
	await expect(teamSelect).toBeEnabled()
	const selectedLabel = await teamSelect.evaluate(
		(element) => (element as HTMLSelectElement).selectedOptions[0]?.textContent,
	)
	expect(selectedLabel).toBe(teamName)

	const assetName = `E2E Team Preselect Moyen ${crypto.randomUUID()}`
	await dialog.getByLabel('Nom').fill(assetName)
	await dialog.getByRole('button', { name: 'Créer un moyen' }).click()
	await expect(dialog).toBeHidden()

	// Criterion 1 — the created Moyen actually landed in that Team's own box…
	await expect(teamBox.getByText(assetName)).toBeVisible()
	// …not in "Sans équipe".
	const unassignedBox = page.getByTestId('team-box').filter({ hasText: 'Sans équipe' })
	await expect(unassignedBox.getByText(assetName)).toHaveCount(0)
})
