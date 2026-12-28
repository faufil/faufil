import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// The Fichiers tab, empty then filled from the Messages, and « Voir le message ». Captures
// compared with docs/design-refs/1729-fichiers-consommation/renders/01-main.png and the
// « Onglet Fichiers, vide » panel of 04-limite.png.

const REFS = path.join(__dirname, '../../../docs/design-refs/1729-fichiers-consommation')
const CAPTURE_DIR = path.join(REFS, 'impl')
// Any picture does for the behaviour.
const PHOTO = path.join(
	__dirname,
	'../../../docs/design-refs/1663-messages-pc/renders/2-bulle-carte.png',
)
const PDF = Buffer.from(
	'%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
)

test('lists the files of the Messages, filters them in the address, opens their message', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E Fichiers Org')
	const opName = `E2E Fichiers Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()

	await page.getByRole('link', { name: /^Fichiers$/ }).click()
	await expect(page).toHaveURL(/\/files/)
	await expect(page.getByText('Aucun fichier')).toBeVisible()
	await expect(page.getByText('Les photos et PDF des Messages arrivent ici.')).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '1733-fichiers-vide.png') })

	await page.getByRole('link', { name: /^Messages\b/ }).click()
	const photo = await readFile(PHOTO)
	await page.getByTestId('composer-file-input').setInputFiles([
		{ name: 'barrage.png', mimeType: 'image/png', buffer: photo },
		{ name: 'rue.png', mimeType: 'image/png', buffer: photo },
		{ name: 'pont.png', mimeType: 'image/png', buffer: photo },
		{ name: 'Plan de circulation.pdf', mimeType: 'application/pdf', buffer: PDF },
	])
	await page.getByPlaceholder(/Message à/).fill('Route coupée au pont')
	await page
		.getByRole('button', { name: /Envoyer/ })
		.last()
		.click()
	await expect(page.getByRole('log').getByRole('button', { name: /^Ouvrir/ })).toHaveCount(3)

	await page.getByRole('link', { name: /^Fichiers$/ }).click()
	const panel = page
	await expect(panel.getByRole('button', { name: 'Tous 4' })).toHaveAttribute(
		'aria-pressed',
		'true',
	)
	await expect(panel.getByRole('button', { name: 'Photos 3' })).toBeVisible()
	await expect(panel.getByRole('button', { name: 'Documents 1' })).toBeVisible()
	await expect(panel.getByText('Plan de circulation.pdf')).toBeVisible()
	await expect(panel.getByText(/PDF · .* · Coordination, /)).toBeVisible()
	await expect(page.getByRole('heading', { name: "Aujourd'hui" })).toBeVisible()
	await expect
		.poll(() =>
			page
				.getByRole('button', { name: 'Ouvrir barrage.png' })
				.getByRole('img')
				.evaluate((img: HTMLImageElement) => img.naturalWidth),
		)
		.toBeGreaterThan(0)
	await page.getByRole('button', { name: 'Ouvrir barrage.png' }).hover()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '1733-fichiers.png') })

	// A filter goes into the address, and survives a reload.
	await panel.getByRole('button', { name: 'Documents 1' }).click()
	await expect(page).toHaveURL(/files=document/)
	await page.reload()
	await expect(page.getByRole('button', { name: 'Documents 1' })).toHaveAttribute(
		'aria-pressed',
		'true',
	)
	await expect(page.getByRole('button', { name: /^Ouvrir/ })).toHaveCount(0)

	// « Voir le message » opens the fil on that Message.
	await page.getByRole('button', { name: 'Voir le message de Plan de circulation.pdf' }).click()
	await expect(page).toHaveURL(/\/messages/)
	await expect(page.getByRole('log').getByText('Plan de circulation.pdf')).toBeVisible()
})
