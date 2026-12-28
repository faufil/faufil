import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// A closed Operation reads its settings as values, under the line that dates the
// closing and offers « Rouvrir l'Opération »; reopening makes them editable without a reload.
// SOS et solo is captured next to docs/design-refs/2280-parametrage/renders/06-operation-cloturee.png
// in light, dark and English.
test.use({ deviceScaleFactor: 2 })

const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2280-parametrage/impl')

async function createOperationAndEnter(page: Page) {
	await createOrgAndEnter(page, 'E2E Cloturee Org')
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(`E2E Cloturee Op ${crypto.randomUUID()}`)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: /^E2E Cloturee Op/ }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

async function advance(page: Page, step: string, confirm: string) {
	await page.getByRole('button', { name: step }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: confirm }).click()
	await expect(page.getByRole('alertdialog')).toHaveCount(0)
}

test('a closed Operation reads its settings, reopens in place, and is captured', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 800 })
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)

	await page.goto(`/operations/${operationId}/parametres/securite`)
	await page.getByRole('switch', { name: 'Sortie en solo' }).click()
	await expect(page.getByText('Enregistré').last()).toBeVisible()

	await page.goto(`/operations/${operationId}/parametres/general`)
	await advance(page, 'Démarrer l’opération', 'Ouvrir')
	await advance(page, 'Clôturer l’opération', 'Clôturer')

	await page.goto(`/operations/${operationId}/parametres/securite`)
	const banner = page.getByRole('note').filter({ hasText: 'Opération clôturée le' })
	await expect(banner).toBeVisible()
	await expect(page.getByRole('switch')).toHaveCount(0)
	await expect(page.getByRole('textbox')).toHaveCount(0)

	for (const [theme, language, file] of [
		['light', 'fr', '06-operation-cloturee.png'],
		['dark', 'fr', '06-operation-cloturee-dark.png'],
		['light', 'en', '06-operation-cloturee-en.png'],
	] as const) {
		await page.evaluate(
			([t, l]) => {
				window.localStorage.setItem('faufil-theme', t)
				window.localStorage.setItem('faufil-language', l)
			},
			[theme, language],
		)
		await page.goto(`/operations/${operationId}/parametres/securite`)
		await expect(page.getByRole('note').first()).toBeVisible()
		await page.waitForTimeout(500)
		await page.screenshot({ path: path.join(CAPTURE_DIR, file), animations: 'disabled' })
	}

	await page.evaluate(() => window.localStorage.setItem('faufil-language', 'fr'))
	await page.goto(`/operations/${operationId}/parametres/securite`)
	await banner.getByRole('button', { name: "Rouvrir l'Opération" }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Rouvrir' }).click()
	await expect(banner).toHaveCount(0)
	await expect(page.getByRole('switch', { name: 'Sortie en solo' })).toBeEnabled()
})
