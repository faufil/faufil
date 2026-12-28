import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { psql } from './psql'
import { createOrgAndEnter, loginAsNewUser, pinMapViewport } from './test-helpers'

// The single import wizard of the Calques tab. Captures are
// compared by hand against docs/design-refs/1514-calques-cartographie/renders/
// 05-import.png, 06-import-gros.png and 13-erreurs.png before the PR.
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'1514-calques-cartographie',
	'impl',
)
const FIXTURE = path.join(__dirname, 'fixtures/points-eau-massif.geojson')

// The labels asserted below are the French ones.
test.use({ locale: 'fr-FR' })

function hasGdal(): boolean {
	try {
		execFileSync('ogrinfo', ['--version'], { stdio: 'ignore' })
		return true
	} catch {
		return false
	}
}

async function enterCalques(page: Page) {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Import Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Import Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()
	await expect(page.getByTestId('layers-panel')).toBeVisible()
}

async function openWizard(page: Page) {
	await page.getByRole('button', { name: 'Importer un fichier' }).click()
	await expect(page.getByTestId('layer-import-wizard')).toBeVisible()
}

// What the server answers to `/summary`, for the states a small fixture cannot reach.
function summaryOf(overrides: Record<string, unknown>) {
	return {
		stageId: '00000000-0000-4000-8000-000000000001',
		summary: {
			format: 'geojson',
			featureCount: 48,
			byGeometry: { point: 48, line: 0, polygon: 0 },
			validCount: 48,
			invalidCount: 0,
			attributes: ['name', 'capacite', 'acces', 'commune', 'altitude', 'etat'],
			crs: { name: 'WGS 84', epsg: 4326 },
			extent: [2.34, 48.85, 2.37, 48.87],
			inPerimeterCount: null,
			layerNames: ['points-eau-massif'],
			asLinkedLayer: false,
			...overrides,
		},
	}
}

test('import a GeoJSON file into a new Calque', async ({ page }) => {
	test.skip(!hasGdal(), 'the server reads sources with GDAL (ogrinfo not found)')
	await enterCalques(page)
	await openWizard(page)

	await page.getByTestId('layer-import-file').setInputFiles(FIXTURE)
	const summary = page.getByTestId('import-summary')
	await expect(summary).toContainText('3')
	await expect(summary).toContainText('points')
	await page.getByRole('button', { name: 'Continuer' }).click()

	await expect(page.getByLabel('Nom du calque')).toHaveValue('points-eau-massif')
	await page.getByRole('button', { name: 'Importer 3 objets' }).click()

	await expect(page.getByTestId('layer-import-wizard')).toBeHidden()
	const tree = page.getByTestId('layers-panel')
	await expect(tree).toContainText('points-eau-massif')
	await expect(tree).toContainText('3')
})

test('the three steps and the choice of destination', async ({ page }) => {
	await enterCalques(page)
	await page.route('**/api/layer-import/summary', (route) => route.fulfill({ json: summaryOf({}) }))
	await openWizard(page)
	await page.getByTestId('layer-import-file').setInputFiles(FIXTURE)

	await expect(page.getByTestId('import-summary')).toContainText('48')
	await expect(page.getByTestId('import-minimap')).toBeVisible()
	await page.getByRole('button', { name: 'Continuer' }).click()

	await expect(page.getByLabel('Nom du calque')).toHaveValue('points-eau-massif')
	await expect(page.getByLabel('Ranger dans')).toBeVisible()
	await expect(page.getByRole('button', { name: 'Importer 48 objets' })).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '05-import.png') })

	// POI and Zones hands the file over to the existing lot wizard.
	await page.getByRole('radio', { name: /Des POI et des Zones/ }).check()
	await page.getByRole('button', { name: 'Continuer' }).click()
	await expect(page.getByRole('dialog')).toContainText("Rien n'est encore créé")
})

test('over 2 000 objects: a read-only linked layer, or only the Périmètre', async ({ page }) => {
	await enterCalques(page)
	await page.route('**/api/layer-import/summary', (route) =>
		route.fulfill({
			json: summaryOf({
				format: 'geopackage',
				featureCount: 4030,
				byGeometry: { point: 0, line: 0, polygon: 4030 },
				validCount: 4030,
				attributes: ['code_insee', 'nom', 'population', 'surface'],
				crs: { name: 'RGF93 v1 / Lambert-93', epsg: 2154 },
				inPerimeterCount: 40,
				asLinkedLayer: true,
			}),
		}),
	)
	await openWizard(page)
	await page.getByTestId('layer-import-file').setInputFiles({
		name: 'communes-auvergne-rhone-alpes.gpkg',
		mimeType: 'application/octet-stream',
		buffer: Buffer.from('stub'),
	})

	await expect(page.getByTestId('import-linked-notice')).toContainText(
		'calque lié, en lecture seule',
	)
	await page.screenshot({ path: path.join(CAPTURE_DIR, '06-import-gros.png') })

	// The Périmètre brings it back under the threshold: objects again, and editable.
	await page.getByRole('button', { name: /Ne garder que les objets du Périmètre/ }).click()
	await expect(page.getByTestId('import-linked-notice')).toBeHidden()
	await page.getByRole('button', { name: 'Continuer' }).click()
	await expect(page.getByRole('button', { name: 'Importer 40 objets' })).toBeVisible()
})

test('a refused address says why and offers a file instead', async ({ page }) => {
	await enterCalques(page)
	for (const step of ['inspect', 'summary']) {
		await page.route(`**/api/layer-import/${step}`, (route) =>
			route.fulfill({ status: 400, json: { error: 'address-refused', message: 'refused' } }),
		)
	}
	await openWizard(page)
	await page.getByLabel("Adresse d'une source").fill('http://192.168.1.20/geoserver/wfs')
	await page.getByLabel('Format').selectOption('wfs')
	await page.getByLabel('Couche', { exact: true }).fill('ns:zones')
	await page.getByRole('button', { name: 'Lire cette adresse' }).click()

	const error = page.getByTestId('import-error')
	await expect(error).toContainText('Adresse refusée')
	await expect(error).toContainText('http://192.168.1.20/geoserver/wfs')
	await expect(error.getByRole('button', { name: "Modifier l'adresse" })).toBeVisible()
	await expect(error.getByRole('button', { name: 'Importer un fichier' })).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '13-erreurs.png') })
})

// Maquette 7 — the sheet of a linked Calque. The link is written straight into the
// database (the server's own conversion needs GDAL, which the first scenario covers).
test('the sheet of a linked Calque', async ({ page }) => {
	await enterCalques(page)
	const operationId = page
		.url()
		.match(/[0-9a-f]{8}-[0-9a-f-]{27}/g)
		?.pop()
	expect(operationId).toBeTruthy()
	const layerId = crypto.randomUUID()
	const sql = `
		INSERT INTO layers (id, operation_id, name) VALUES ('${layerId}', '${operationId}', 'communes-auvergne-rhone-alpes');
		INSERT INTO layer_links (layer_id, operation_id, source_kind, source_format, original_name, size_bytes, feature_count, status, refreshed_at)
		VALUES ('${layerId}', '${operationId}', 'file', 'geopackage', 'communes-auvergne-rhone-alpes.gpkg', 18874368, 4030, 'ready', now());`
	psql(sql)
	await page.reload()
	await pinMapViewport(page)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()
	await page.getByText('communes-auvergne-rhone-alpes').first().click()

	await expect(page.getByRole('button', { name: 'Actualiser' })).toBeVisible()
	await expect(page.getByRole('button', { name: 'Retirer' })).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '07-calque-lie.png') })
})
