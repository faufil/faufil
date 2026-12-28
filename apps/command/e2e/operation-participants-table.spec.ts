import path from 'node:path'

import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// The Personnes tab of Participants renders as a table with its search and
// role filter, and is captured next to the op-02 mockup.
const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/1602-parametres-organisation/impl',
)

test('the Participants table searches, filters and is captured', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)

	const orgName = `E2E Participants Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(`E2E Participants Op ${crypto.randomUUID()}`)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: /^E2E Participants Op/ }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	const operationId = new URL(page.url()).pathname.split('/')[2]

	await page.goto(`/operations/${operationId}/parametres/participants`)
	const table = page.getByRole('table')
	await expect(table.getByRole('columnheader', { name: 'Moyen' })).toBeVisible()
	await expect(table.getByText('Vous')).toBeVisible()
	await expect(table.getByText('Aucun', { exact: true })).toBeVisible()

	const filter = page.getByRole('combobox', { name: 'Filtrer par rôle' })
	await filter.selectOption('OBSERVER')
	await expect(page.getByText('Aucune personne trouvée.')).toBeVisible()
	await filter.selectOption('')
	await expect(table.getByText('Vous')).toBeVisible()

	await page.getByRole('button', { name: 'Les rôles' }).click()
	await expect(page.getByText('Consulte sans rien modifier')).toBeVisible()
	await page.waitForTimeout(500)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, 'op-02-participants.png'),
		animations: 'disabled',
	})
})
