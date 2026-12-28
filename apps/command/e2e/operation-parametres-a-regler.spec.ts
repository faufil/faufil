import path from 'node:path'

import { expect, test } from '@playwright/test'

import { createOperationAndGoToMembers, createOrgAndEnter, loginAsNewUser } from './test-helpers'

// The overview is captured next to 03-vue-densemble.png in light, dark and English.
const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2280-parametrage/impl')

// « À régler » lists only what is missing, each line leads to its section, and the
// menu entries are links that open in a new tab.
test('À régler lists what is missing and drops a line once it is set', async ({
	page,
	context,
}) => {
	await page.setViewportSize({ width: 1440, height: 800 })
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E À régler Org')
	const { settingsNav } = await createOperationAndGoToMembers(page, 'E2E À régler Op')
	await settingsNav.getByRole('link', { name: 'Vue d’ensemble' }).click()
	const operationId = new URL(page.url()).pathname.split('/')[2]

	// The rail highlights Paramètres on its sub-pages.
	await expect(page.getByRole('link', { name: /^Paramètres$/ })).toHaveAttribute(
		'aria-current',
		'page',
	)

	const pending = page.locator('[data-slot="card"]').filter({
		has: page.getByRole('heading', { name: 'À régler' }),
	})
	for (const line of [
		'Aucun Moyen',
		'Aucun Participant invité',
		'Pas de périmètre',
		'Aucun Responsable d’alerte',
		'Un seul Admin',
	]) {
		await expect(pending.getByText(line, { exact: true })).toBeVisible()
	}
	// A new Operation has its SOS on: nothing to say about it.
	await expect(pending.getByText('SOS désactivé')).toHaveCount(0)

	await pending.getByRole('link', { name: 'Choisir' }).click()
	await expect(page).toHaveURL(`/operations/${operationId}/parametres/securite`)
	await page.getByRole('button', { name: 'Ajouter' }).click()
	await page.getByRole('searchbox').press('Tab')
	await page.keyboard.press('Enter')
	await expect(page.getByRole('button', { name: /^Retirer / })).toBeVisible()

	await settingsNav.getByRole('link', { name: 'Vue d’ensemble' }).click()
	await expect(pending.getByText('Un seul Admin', { exact: true })).toBeVisible()
	await expect(pending.getByText('Aucun Responsable d’alerte')).toHaveCount(0)
	await page.mouse.move(0, 0)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '03-vue-densemble.png'),
		animations: 'disabled',
	})

	// A middle click opens the section in a new tab.
	const [tab] = await Promise.all([
		context.waitForEvent('page'),
		settingsNav.getByRole('link', { name: 'Général' }).click({ button: 'middle' }),
	])
	await tab.waitForURL(`**/operations/${operationId}/parametres/general`)
	await tab.close()

	await page.evaluate(() => window.localStorage.setItem('faufil-theme', 'dark'))
	await page.reload()
	await expect(pending.getByText('Un seul Admin', { exact: true })).toBeVisible()
	await page.mouse.move(0, 0)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '03-vue-densemble-dark.png'),
		animations: 'disabled',
	})

	await page.evaluate(() => {
		window.localStorage.setItem('faufil-theme', 'light')
		window.localStorage.setItem('faufil-language', 'en')
	})
	await page.reload()
	await expect(page.getByText('Only one Admin', { exact: true })).toBeVisible()
	await page.mouse.move(0, 0)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, '03-vue-densemble-en.png'),
		animations: 'disabled',
	})
})
