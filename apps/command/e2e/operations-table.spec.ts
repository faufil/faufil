import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// The name of an Operation is the only link to it, stretched over its row: a click
// anywhere on the row opens it, Ctrl/Cmd+click opens a new tab, the gear stays its own
// link. A cell is clicked at its position (`force`): the link's overlay is what receives it.
test('a click anywhere on a row of the list opens the Operation, the gear its Paramètres', async ({
	page,
	context,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await createOrgAndEnter(page, 'E2E Table Org')

	const opName = `E2E Table Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	const row = page.getByRole('row').filter({ hasText: opName })
	await expect(row).toBeVisible()
	const listUrl = page.url()

	// Keyboard: the name, then the gear.
	const name = row.getByRole('link', { name: opName, exact: true })
	await name.focus()
	await page.keyboard.press('Tab')
	await expect(row.getByRole('link', { name: `Paramètres de ${opName}` })).toBeFocused()

	const dateCell = row.getByRole('cell').nth(2)
	const [tab] = await Promise.all([
		context.waitForEvent('page'),
		dateCell.click({ modifiers: ['ControlOrMeta'], force: true }),
	])
	await tab.waitForURL(/\/operations\/[^/]+$/)
	await tab.close()
	await expect(page).toHaveURL(listUrl)

	await row.getByRole('link', { name: `Paramètres de ${opName}` }).click()
	await expect(page).toHaveURL(/\/operations\/[^/]+\/parametres/)
	await page.goBack()

	await row.getByRole('cell').nth(4).click({ force: true })
	await expect(page).toHaveURL(/\/operations\/[^/]+$/)
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
})
