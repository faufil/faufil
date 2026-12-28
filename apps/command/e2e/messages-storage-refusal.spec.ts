import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { expect, test } from '@playwright/test'

import { psql } from './psql'
import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// A file the trial has no room for comes back to the composer with its red line, and
// « Voir la consommation » for the owning Organisation's Admin. Captured next to the « Refus dans
// l'App Coordination » panel of design-refs/1729-fichiers-consommation 04-limite.png.

const REFS = path.join(__dirname, '../../../docs/design-refs/1729-fichiers-consommation')
const CAPTURE_DIR = path.join(REFS, 'impl')
const PHOTO = path.join(
	__dirname,
	'../../../docs/design-refs/1663-messages-pc/renders/2-bulle-carte.png',
)
const PDF = Buffer.from(
	'%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
)
const TRIAL_BYTES = 50 * 1024 * 1024
// Room for the two small PDFs, not for the photo.
const ROOM_LEFT = 8 * 1024

test('a file refused for lack of space comes back to the composer', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const { organizationId } = await createOrgAndEnter(page, 'Marais Vivants')
	const opName = `Essai Marais Vivants ${crypto.randomUUID().slice(0, 4)}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByRole('link', { name: opName, exact: true })).toBeVisible()

	const operationId = psql(
		`select id from operations where owning_organization_id = '${organizationId}' and name = '${opName}'`,
	)
	psql(`
		update organizations set tier = 'TRIAL' where id = '${organizationId}';
		insert into message_attachments (id, operation_id, target_type, mime_type, size)
		values ('${crypto.randomUUID()}', '${operationId}', 'operation', 'image/webp', ${TRIAL_BYTES - ROOM_LEFT});`)

	await page.getByRole('link', { name: opName, exact: true }).click()
	await page.getByRole('link', { name: /^Messages\b/ }).click()
	await page.getByTestId('composer-file-input').setInputFiles([
		{ name: 'Plan de circulation.pdf', mimeType: 'application/pdf', buffer: PDF },
		{ name: 'Barrage.png', mimeType: 'image/png', buffer: await readFile(PHOTO) },
		{ name: 'Itinéraire.pdf', mimeType: 'application/pdf', buffer: PDF },
	])
	await page.getByPlaceholder(/Message à/).fill('Route coupée au pont, photo du barrage')
	await page
		.getByRole('button', { name: /Envoyer/ })
		.last()
		.click()

	const alert = page.getByRole('alert').filter({ hasText: 'plus de place' })
	await expect(alert).toContainText('Barrage.png')
	await expect(page.getByRole('link', { name: 'Voir la consommation' })).toBeVisible()
	await expect(page.getByPlaceholder(/Message à/)).toHaveValue(
		'Route coupée au pont, photo du barrage',
	)
	await expect(page.getByRole('log').getByText('Route coupée au pont')).toHaveCount(0)
	await page.screenshot({ path: path.join(CAPTURE_DIR, '1734-limite.png') })
	// The composer alone: the closest block holding both the field and the link.
	await page
		.getByPlaceholder(/Message à/)
		.locator('xpath=ancestor::div[.//a[normalize-space()="Voir la consommation"]][1]')
		.screenshot({ path: path.join(CAPTURE_DIR, '1734-limite-composeur.png') })
})
