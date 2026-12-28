import { expect, test } from '@playwright/test'

import { createOperationAndEnter } from './operation-tab-helpers'
import { loginAsNewUser } from './test-helpers'

// Real links: Cmd or Ctrl + clic opens a new browser tab on the right page, the page
// you are on does not move. Same pattern as operations-table.spec.ts.
test('Cmd or Ctrl + clic on « Administration » and on a tab opens a new browser tab', async ({
	page,
	context,
}) => {
	await loginAsNewUser(page)
	const { operationId } = await createOperationAndEnter(page)
	const start = page.url()

	await page.getByRole('button', { name: 'E2E Test User' }).click()
	const [admin] = await Promise.all([
		context.waitForEvent('page'),
		page.getByRole('menuitem', { name: 'Administration' }).click({ modifiers: ['ControlOrMeta'] }),
	])
	await admin.waitForURL(/\/instance-admin/)
	await admin.close()
	await expect(page).toHaveURL(start)

	await page.keyboard.press('Escape')
	const [journal] = await Promise.all([
		context.waitForEvent('page'),
		page.getByRole('link', { name: /^Journal$/ }).click({ modifiers: ['ControlOrMeta'] }),
	])
	await journal.waitForURL(`**/operations/${operationId}/journal`)
	await expect(journal.getByRole('link', { name: /^Journal$/ })).toHaveAttribute(
		'aria-current',
		'page',
	)
	await journal.close()
	await expect(page).toHaveURL(start)
	await expect(page.getByRole('link', { name: /^Pilotage$/ })).toHaveAttribute(
		'aria-current',
		'page',
	)

	// A plain click stays in this tab, without a reload.
	await page.evaluate(() => {
		;(window as { stillHere?: boolean }).stillHere = true
	})
	await page.getByRole('link', { name: /^Journal$/ }).click()
	await expect(page).toHaveURL(`/operations/${operationId}/journal`)
	expect(await page.evaluate(() => (window as { stillHere?: boolean }).stillHere)).toBe(true)

	// Keyboard: Tab to a rail link, Enter opens it.
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).focus()
	await page.keyboard.press('Enter')
	await expect(page).toHaveURL(`/operations/${operationId}/poi`)

	// Keyboard: arrows then Enter open a menu entry.
	await page.getByRole('button', { name: 'EU E2E Test User', exact: true }).focus()
	await page.keyboard.press('Enter')
	await page.getByRole('menuitem', { name: 'Mes organisations' }).focus()
	await page.keyboard.press('ArrowDown')
	await expect(page.getByRole('menuitem', { name: 'Mes opérations' })).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(page).toHaveURL('/my-operations')
})
