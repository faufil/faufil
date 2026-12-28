import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { type Page, expect, test } from '@playwright/test'
import { unzipSync } from 'fflate'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// « Exporter… » in Paramètres › Général: the dialog hands the export route to
// the browser, which saves the zip. Captured next to the op-12 mockup.

test.use({ locale: 'fr-FR' })

const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/1602-parametres-organisation/impl',
)

async function createOperationAndEnter(page: Page) {
	const orgName = `E2E Export Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(`E2E Export Op ${crypto.randomUUID()}`)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: /^E2E Export Op/ }).click()
	await expect(page).toHaveURL(/\/operations\/[^/?]+\/equipes$/)
	return new URL(page.url()).pathname.split('/')[2]
}

test('export an Operation as a zip from Paramètres › Général', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const operationId = await createOperationAndEnter(page)
	await page.goto(`/operations/${operationId}/parametres/general`)

	const trigger = page.getByRole('button', { name: 'Exporter…' })
	await expect(trigger).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'op-12-general-donnees.png') })
	await trigger.click()
	const dialog = page.getByRole('dialog', { name: 'Exporter les données' })
	await expect(dialog.getByRole('checkbox', { name: /^Positions/ })).toBeChecked()
	await expect(
		dialog.getByRole('checkbox', { name: 'Inclure les noms des personnes' }),
	).not.toBeChecked()
	await dialog.evaluate((el) =>
		Promise.allSettled(el.getAnimations({ subtree: true }).map((animation) => animation.finished)),
	)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'op-12-general-export.png') })
	await page.evaluate(() => document.documentElement.classList.add('dark'))
	await page.waitForTimeout(500)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'op-12-general-export-sombre.png') })
	await page.evaluate(() => document.documentElement.classList.remove('dark'))

	await dialog.getByRole('checkbox', { name: /^Traces des Moyens/ }).uncheck()
	await dialog.getByRole('checkbox', { name: /^Affectations/ }).uncheck()
	const downloading = page.waitForEvent('download')
	await dialog.getByRole('button', { name: 'Exporter', exact: true }).click()
	const download = await downloading
	await expect(dialog).toBeHidden()
	await expect(trigger).toBeFocused()
	await expect(page).toHaveURL(/\/parametres\/general$/)

	expect(download.suggestedFilename()).toMatch(/^E2E-Export-Op-.*-\d{4}-\d{2}-\d{2}\.zip$/)
	const files = unzipSync(new Uint8Array(await readFile((await download.path()) as string)))
	expect(Object.keys(files).sort()).toEqual([
		'LISEZMOI.txt',
		'depeches.csv',
		'poi.geojson',
		'poi.kml',
		'positions.csv',
		'zones.geojson',
		'zones.kml',
	])
})
