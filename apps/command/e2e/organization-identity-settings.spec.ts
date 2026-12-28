import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'

import { expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// The Organization's Identité page, captured next to org-05, and its « Réglages »
// page, captured next to 2280-parametrage/08. The Verrou applicatif stays hidden for now.
const IDENTITY_CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/1602-parametres-organisation/impl',
)
const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2280-parametrage/impl')
const execFileAsync = promisify(execFile)

// Four Operations closed 60 days ago: out of reach of the UI (seed-e2e-closed-operations.ts).
async function seedClosedOperations(organizationId: string): Promise<void> {
	await execFileAsync('pnpm', [
		'--filter',
		'@faufil/api',
		'seed:e2e-closed-operations',
		organizationId,
	])
}

test('Organization: Identité and Réglages, captures', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)

	const orgName = `E2E Identity Org ${crypto.randomUUID()}`
	const tag = `E2E-${crypto.randomUUID().slice(0, 3)}`
	await createOrganizationInDialog(page, orgName, tag)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	const organizationId = new URL(page.url()).pathname.split('/')[2]
	const capture = async (name: string) => {
		await page.waitForTimeout(300)
		await page.screenshot({ path: path.join(CAPTURE_DIR, `${name}.png`), animations: 'disabled' })
	}

	// Identité: the sigle stands in for the missing logo; a rename saves on its own.
	await page.goto(`/organizations/${organizationId}/identity`)
	await expect(page.getByRole('heading', { name: 'Identité' })).toBeVisible()
	await expect(page.locator('[data-slot="card"]').getByText(tag, { exact: true })).toBeVisible()
	const renamed = `${orgName} bis`
	const nameField = page.getByRole('textbox', { name: 'Nom' })
	await nameField.fill('  ')
	await nameField.press('Enter')
	await expect(page.getByText('Obligatoire.')).toBeVisible()
	await nameField.fill(` ${renamed} `)
	// The reload waits for the save: it otherwise races the request.
	await Promise.all([
		page.waitForResponse((response) => response.url().includes('organization.update')),
		nameField.press('Enter'),
	])
	await expect(page.getByText('Enregistré')).toBeVisible()
	await page.reload()
	await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue(renamed)
	await page.waitForTimeout(500)
	await page.screenshot({
		path: path.join(IDENTITY_CAPTURE_DIR, 'org-05-identite.png'),
		animations: 'disabled',
	})

	// « Réglages » (2280-parametrage, 08): the old address leads there, going through the
	// page with the keyboard saves nothing, a shorter window names the Operations it anonymizes.
	await seedClosedOperations(organizationId ?? '')
	await page.goto(`/organizations/${organizationId}/security`)
	await expect(page).toHaveURL(`/organizations/${organizationId}/policies`)
	await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible()
	await expect(page.getByText(/verrou/i)).toHaveCount(0)
	const retention = page.getByRole('combobox', { name: 'Anonymiser après la clôture' })
	await expect(retention).toHaveValue('180')
	await capture('08-organisation-reglages')
	await retention.focus()
	for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
	await expect(page.getByText('Enregistré')).toHaveCount(0)

	await retention.selectOption('30')
	const dialog = page.getByRole('dialog')
	await expect(dialog.getByRole('heading', { name: 'Passer de 180 à 30 jours ?' })).toBeVisible()
	await expect(dialog.getByText('4 Opérations clôturées')).toBeVisible()
	await capture('08-organisation-reglages-confirmation')
	await dialog.getByRole('button', { name: 'Garder 180 jours' }).click()
	await page.reload()
	await expect(retention).toHaveValue('180')

	await retention.selectOption('30')
	await page.getByRole('dialog').getByRole('button', { name: 'Passer à 30 jours' }).click()
	await expect(page.getByText('Enregistré')).toBeVisible()
	await page.reload()
	await expect(retention).toHaveValue('30')

	// A longer window saves without asking.
	await retention.selectOption('90')
	await expect(page.getByText('Enregistré')).toBeVisible()
	await expect(page.getByRole('dialog')).toHaveCount(0)
	await expect(page.getByRole('button', { name: 'Supprimer…' })).toBeVisible()

	await page.evaluate(() => window.localStorage.setItem('faufil-theme', 'dark'))
	await page.reload()
	await expect(retention).toHaveValue('90')
	await capture('08-organisation-reglages-dark')

	await page.evaluate(() => {
		window.localStorage.setItem('faufil-theme', 'light')
		window.localStorage.setItem('faufil-language', 'en')
	})
	await page.reload()
	const retentionEn = page.getByRole('combobox', { name: 'Anonymize after closing' })
	await expect(retentionEn).toHaveValue('90')
	await capture('08-organisation-reglages-en')
	await retentionEn.selectOption('30')
	await expect(page.getByRole('dialog').getByText('4 Operations')).toBeVisible()
	await capture('08-organisation-reglages-confirmation-en')
})
