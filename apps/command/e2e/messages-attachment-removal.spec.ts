import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// A photo opened full size, and an Admin's removal seen without a reload on a second
// open workstation. Captures compared with docs/design-refs/1663-messages-pc/renders/
// 4-photo-ouverte.png and 3-details.png (« Retirer (Admin) », « Photo retirée »).

const REFS = path.join(__dirname, '../../../docs/design-refs/1663-messages-pc')
const CAPTURE_DIR = path.join(REFS, 'captures')
// A photo-sized picture for the captures; any image does for the behaviour.
const PHOTO = path.join(REFS, 'renders', '2-bulle-carte.png')
const TEXT = 'Rue Rabelais fermée, on ne passe pas.'

test('opens a photo full size, and a removal shows at once on a second workstation', async ({
	page,
	context,
	browser,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E Retrait Org')
	const opName = `E2E Retrait Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await page.getByRole('link', { name: /^Messages\b/ }).click()

	const photo = await readFile(PHOTO)
	await page.getByTestId('composer-file-input').setInputFiles([
		{ name: 'barrage.png', mimeType: 'image/png', buffer: photo },
		{ name: 'rue.png', mimeType: 'image/png', buffer: photo },
	])
	await page.getByPlaceholder(/Message à/).fill(TEXT)
	await page
		.getByRole('button', { name: /Envoyer/ })
		.last()
		.click()
	const conversation = page.getByRole('log')
	await expect(conversation.getByRole('button', { name: /^Ouvrir/ })).toHaveCount(2)

	// The second workstation: the same Admin on the same fil, photo open full size. Its own browser
	// context, as on another computer: a second tab would share the first one's six HTTP/1.1
	// connections, all held by its live subscriptions, and never load.
	const secondContext = await browser.newContext({
		storageState: await context.storageState(),
		viewport: { width: 1440, height: 900 },
		locale: 'fr-FR',
	})
	const second = await secondContext.newPage()
	await second.goto(page.url())
	const secondConversation = second.getByRole('log')
	await secondConversation.getByRole('button', { name: 'Ouvrir barrage.png' }).click()
	const secondViewer = second.getByRole('dialog')
	await expect(secondViewer).toContainText('1 sur 2')

	// The first workstation opens it too, steps with the keyboard and removes it.
	const thumbnail = conversation.getByRole('button', { name: 'Ouvrir barrage.png' })
	await thumbnail.focus()
	await page.keyboard.press('Enter')
	const viewer = page.getByRole('dialog')
	await expect(viewer).toContainText(TEXT)
	await page.keyboard.press('ArrowRight')
	await expect(viewer).toContainText('2 sur 2')
	await page.keyboard.press('ArrowLeft')
	await expect(viewer).toContainText('1 sur 2')
	await expect
		.poll(() => viewer.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0)
	await page.screenshot({ path: path.join(CAPTURE_DIR, '1689-photo-ouverte.png') })

	await viewer.getByRole('button', { name: 'Retirer' }).click()
	const confirm = page.getByRole('alertdialog')
	await expect(confirm).toContainText('Retirer cette image ?')
	await expect(confirm.getByRole('button', { name: 'Annuler' })).toBeFocused()
	await confirm.screenshot({ path: path.join(CAPTURE_DIR, '1689-confirmation.png') })
	await confirm.getByRole('button', { name: 'Retirer' }).click()
	await expect(viewer).toContainText('Image retirée')

	// No reload on the second workstation: its open viewer and its conversation follow.
	await expect(secondViewer).toContainText('Image retirée')
	await second.keyboard.press('Escape')
	await expect(secondConversation.getByText('Image retirée')).toBeVisible()
	await expect(secondConversation.getByRole('button', { name: /^Ouvrir/ })).toHaveCount(1)
	await secondContext.close()

	await page.keyboard.press('Escape')
	await expect(thumbnail).toHaveCount(0)
	await expect(conversation.getByRole('button', { name: 'Ouvrir rue.png' })).toBeVisible()
	await expect(viewer).toHaveCount(0)
	await expect(conversation.getByText('Image retirée')).toBeVisible()
	await page.mouse.move(0, 0)
	await conversation.screenshot({ path: path.join(CAPTURE_DIR, '1689-photo-retiree.png') })
})
