import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// Images and a PDF joined from the App PC, through the real upload route, and the
// captures compared with docs/design-refs/1663-messages-pc/renders/3-details.png.

const AVATAR = path.join(__dirname, 'fixtures', 'avatar.png')
const CAPTURE_DIR = path.join(__dirname, '../../../docs/design-refs/1663-messages-pc/captures')

const PDF = Buffer.from(
	'%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
)

test('joins photos and a PDF to a Message, refuses a video, shows them in the conversation', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E Fichiers Org')
	const opName = `E2E Fichiers Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await page.getByRole('link', { name: /^Messages\b/ }).click()

	const field = page.getByPlaceholder(/Message à/)
	await expect(field).toBeVisible()
	const composer = page.locator('.rounded-xl.border').filter({ has: field })
	await composer.screenshot({ path: path.join(CAPTURE_DIR, '1688-avant-composer.png') })

	await page.getByTestId('composer-file-input').setInputFiles([
		{ name: 'equipe.png', mimeType: 'image/png', buffer: await readFile(AVATAR) },
		{ name: 'barrage.png', mimeType: 'image/png', buffer: await readFile(AVATAR) },
		{ name: 'Plan de circulation.pdf', mimeType: 'application/pdf', buffer: PDF },
		{ name: 'parking.mov', mimeType: 'video/quicktime', buffer: Buffer.from('mov') },
	])
	await expect(page.getByRole('alert')).toContainText('parking.mov : images et PDF seulement')
	const ready = page.getByRole('list', { name: 'Fichiers prêts' })
	await expect(ready.getByRole('listitem')).toHaveCount(3)
	// Files alone are enough to send: the text is optional.
	await expect(composer.getByRole('button', { name: /Envoyer/ })).toBeEnabled()
	await page.mouse.move(0, 0)
	await composer.screenshot({ path: path.join(CAPTURE_DIR, '1688-apres-composer.png') })

	await field.fill('Rue Rabelais fermée, on ne passe pas.')
	await page
		.getByRole('button', { name: /Envoyer/ })
		.last()
		.click()

	const conversation = page.getByRole('log')
	await expect(conversation.getByText('Rue Rabelais fermée, on ne passe pas.')).toBeVisible()
	await expect(conversation.getByText('Plan de circulation.pdf')).toBeVisible()
	await expect(conversation.getByRole('img')).toHaveCount(2)
	await expect(conversation.getByRole('link', { name: /Télécharger/ })).toHaveAttribute(
		'href',
		/\/api\/message-attachments\/[0-9a-f-]+$/,
	)
	// The thumbnails really load from the API, cookie included.
	await expect
		.poll(() =>
			conversation
				.getByRole('img')
				.first()
				.evaluate((img: HTMLImageElement) => img.naturalWidth),
		)
		.toBeGreaterThan(0)
	await expect(page.getByRole('alert')).toHaveCount(0)
	await conversation.screenshot({ path: path.join(CAPTURE_DIR, '1688-apres-conversation.png') })
})
