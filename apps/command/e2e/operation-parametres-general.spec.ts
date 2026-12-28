import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// Paramètres › Général: the name saves on its own, a blank one is refused in French,
// and the deletion dialog lists what goes, opens the export and wants the name typed back.
// Captured next to 07-supprimer.png in light, dark and English.
const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2280-parametrage/impl')

async function createOperationAndEnter(page: Page, opName: string) {
	const orgName = `E2E General Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

async function addAsset(page: Page, operationId: string, name: string) {
	await page.goto(`/operations/${operationId}/parametres/moyens`)
	await page.getByRole('button', { name: 'Créer un moyen' }).click()
	await page.getByLabel('Nom').fill(name)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer un moyen' }).click()
	await expect(page.getByRole('dialog')).toHaveCount(0)
}

async function capture(page: Page, name: string) {
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, `${name}.png`), animations: 'disabled' })
}

test('Général saves the name, refuses a blank one, and deletes behind the name', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const opName = `Veille ${crypto.randomUUID().slice(0, 8)}`
	const operationId = await createOperationAndEnter(page, opName)
	await addAsset(page, operationId ?? '', 'VL 1')
	await addAsset(page, operationId ?? '', 'VL 2')
	await page.goto(`/operations/${operationId}/parametres/general`)

	// A blank name stays in the field with a French reason; nothing is sent.
	const name = page.getByLabel('Nom')
	await name.fill('   ')
	await name.press('Tab')
	await expect(page.getByText('Obligatoire.')).toBeVisible()
	await expect(name).toHaveValue('   ')

	// Spaces around a name are dropped, and the save says so.
	const renamed = `${opName} bis`
	await name.fill(`  ${renamed}  `)
	await name.press('Enter')
	await expect(page.getByText('Enregistré')).toBeVisible()
	await page.reload()
	await expect(page.getByLabel('Nom')).toHaveValue(renamed)

	await page.getByRole('button', { name: 'Supprimer…' }).click()
	const dialog = page.getByRole('dialog')
	await expect(dialog.getByText('2 moyens et leurs traces')).toBeVisible()
	const confirm = dialog.getByRole('button', { name: 'Supprimer définitivement' })
	await expect(confirm).toBeDisabled()
	await capture(page, '07-supprimer')

	// « Exporter avant de supprimer » opens the export; Annuler comes back to the deletion.
	await dialog.getByRole('button', { name: 'Exporter avant de supprimer' }).click()
	await expect(dialog.getByRole('button', { name: 'Exporter', exact: true })).toBeVisible()
	await dialog.getByRole('button', { name: 'Annuler' }).click()
	const typed = dialog.getByLabel('Recopier le nom de l’opération')
	await typed.fill(`${renamed.slice(0, -1)}`)
	await expect(confirm).toBeDisabled()
	await typed.fill(` ${renamed} `)
	await expect(confirm).toBeEnabled()
	await capture(page, '07-supprimer-nom-recopie')

	await page.evaluate(() => window.localStorage.setItem('faufil-theme', 'dark'))
	await page.reload()
	await page.getByRole('button', { name: 'Supprimer…' }).click()
	await capture(page, '07-supprimer-dark')

	await page.evaluate(() => {
		window.localStorage.setItem('faufil-theme', 'light')
		window.localStorage.setItem('faufil-language', 'en')
	})
	await page.reload()
	await page.getByRole('button', { name: 'Delete…' }).click()
	await expect(page.getByRole('dialog').getByText('2 assets and their tracks')).toBeVisible()
	await capture(page, '07-supprimer-en')
	await page.keyboard.press('Escape')

	await page.evaluate(() => window.localStorage.setItem('faufil-language', 'fr'))
	await page.reload()
	await page.getByRole('button', { name: 'Supprimer…' }).click()
	await page.getByRole('dialog').getByLabel('Recopier le nom de l’opération').fill(renamed)
	await page.getByRole('dialog').getByRole('button', { name: 'Supprimer définitivement' }).click()
	await expect(page.getByRole('heading', { name: 'Opérations' })).toBeVisible()
})
