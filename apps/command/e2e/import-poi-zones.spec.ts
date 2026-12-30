import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { mockImportReading } from './import-reading-mock'
import { createOperationAndGoToMembers, createOrgAndEnter, loginAsNewUser } from './test-helpers'

// An address read by the server becomes POI, not only a file. The captures of the
// Destination step (option offered, option greyed out) go with the PR.
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'2920-import-poi-zones',
	'captures',
)

const ADDRESS = 'https://data.example.test/geoserver/wfs?apikey=secret-key'

const STATIONS = {
	type: 'FeatureCollection',
	features: ['Bellecour', 'Terreaux', 'Part-Dieu'].map((name, index) => ({
		type: 'Feature',
		properties: { name: `Station ${name}`, nom: `Station ${name}`, capacite: String(index) },
		geometry: { type: 'Point', coordinates: [4.83 + index / 100, 45.76] },
	})),
}

async function readAddress(page: Page) {
	await page.route('**/api/layer-import/inspect', (route) =>
		route.fulfill({ status: 422, json: { error: 'unreadable', message: '' } }),
	)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()
	await page.getByRole('button', { name: 'Importer un fichier' }).click()
	await page.getByLabel("Adresse d'une source").fill(ADDRESS)
	await page.getByLabel('Format').selectOption('wfs')
	await page.getByLabel('Couche', { exact: true }).fill('lyon:stations')
	await page.getByRole('button', { name: 'Lire cette adresse' }).click()
	await page.getByRole('button', { name: 'Continuer' }).click()
}

test.beforeEach(async ({ page }) => {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E Import POI Org')
	await createOperationAndGoToMembers(page, 'E2E Import POI Op')
})

test('an address read by the server becomes POI of the Type chosen for all', async ({ page }) => {
	await mockImportReading(page, STATIONS, { format: 'wfs', layerNames: ['lyon:stations'] })
	await readAddress(page)

	const poiOption = page.getByRole('radio', { name: /Des POI et des Zones/ })
	await expect(poiOption).toBeEnabled()
	await poiOption.check()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '01-destination-proposee.png') })
	await page.getByRole('button', { name: 'Continuer' }).click()

	const dialog = page.getByTestId('import-lot-wizard')
	await expect(dialog.getByText("→ Points d'intérêt")).toBeVisible()
	await dialog.getByRole('button', { name: 'Continuer' }).click()
	await expect(dialog.getByLabel('Nom du lot')).toHaveValue('lyon:stations')
	await dialog.getByLabel('Correspondance attribut → Type de POI').selectOption('')
	const typeForAll = dialog.getByLabel('Type de tous les points')
	await typeForAll.selectOption({ index: 1 })

	const created = page.waitForRequest((request) => request.url().includes('importBatch.create'))
	await dialog.getByRole('button', { name: 'Importer 3 objets' }).click()
	const body = (await created).postData() ?? ''
	expect(body).toContain('"sourceFilename":"data.example.test"')
	expect(body).not.toContain('secret-key')
	await expect(page.getByText('Lot « lyon:stations » importé.')).toBeVisible()

	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await expect(page.getByText('lyon:stations', { exact: true })).toBeVisible()
	await expect(page.getByText('3 points', { exact: false })).toBeVisible()
})

test('« Des POI et des Zones » greyed out says why, above 2 000 objects', async ({ page }) => {
	await mockImportReading(page, STATIONS, { format: 'wfs', validCount: 4030 })
	await readAddress(page)

	await expect(page.getByRole('radio', { name: /Des POI et des Zones/ })).toBeDisabled()
	await expect(page.getByText(/2 000 objets au plus, cette source en a 4\s030\./)).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '02-destination-grisee.png') })
})
