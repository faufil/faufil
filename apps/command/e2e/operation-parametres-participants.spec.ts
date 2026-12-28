import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// Participants: « Ajouter des personnes » beside the title, underlined tabs, no
// Organisation column on a single-Organisation Operation, and both empty states. Captured
// next to 04-participants.png in light, dark and English.
const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2280-parametrage/impl')

async function createOperationAndEnter(page: Page) {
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
	return new URL(page.url()).pathname.split('/')[2]
}

async function capture(page: Page, name: string) {
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, `${name}.png`), animations: 'disabled' })
}

test('Participants: button in the header, empty states, captured', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)
	await page.goto(`/operations/${operationId}/parametres/participants`)

	const heading = page.getByRole('heading', { name: 'Participants', exact: true })
	const addPeople = page.getByRole('button', { name: 'Ajouter des personnes' })
	await expect(heading).toBeVisible()
	const [headingBox, buttonBox] = [await heading.boundingBox(), await addPeople.boundingBox()]
	expect(buttonBox && headingBox && buttonBox.y < headingBox.y + 40).toBe(true)

	const table = page.getByRole('table')
	await expect(table.getByText('Vous')).toBeVisible()
	await expect(table.getByRole('columnheader', { name: 'Organisation' })).toHaveCount(0)
	await capture(page, '04-participants')

	await page.getByRole('searchbox', { name: 'Rechercher une personne' }).fill('zodiac')
	await expect(page.getByText('Aucune personne pour « zodiac »')).toBeVisible()
	await capture(page, '04-participants-recherche')
	await page.getByRole('button', { name: 'Effacer la recherche' }).click()
	await expect(table.getByText('Vous')).toBeVisible()

	await page.getByRole('tab', { name: /^Invitations et QR codes/ }).click()
	await expect(page.getByText('Aucun QR code actif')).toBeVisible()
	await expect(page.getByRole('heading', { name: 'QR codes actifs' })).toHaveCount(0)
	await capture(page, '04-participants-invitations')
	await page.getByRole('button', { name: 'Créer un QR code' }).click()
	await expect(page.getByRole('dialog', { name: 'QR code ou lien' })).toBeVisible()
	await page.keyboard.press('Escape')
	await page.keyboard.press('Escape')

	await page.evaluate(() => window.localStorage.setItem('faufil-theme', 'dark'))
	await page.reload()
	await expect(page.getByRole('table').getByText('Vous')).toBeVisible()
	await capture(page, '04-participants-dark')

	await page.evaluate(() => {
		window.localStorage.setItem('faufil-theme', 'light')
		window.localStorage.setItem('faufil-language', 'en')
	})
	await page.reload()
	await expect(page.getByRole('button', { name: 'Add people' })).toBeVisible()
	await expect(page.getByRole('table').getByText('You')).toBeVisible()
	await capture(page, '04-participants-en')
})
