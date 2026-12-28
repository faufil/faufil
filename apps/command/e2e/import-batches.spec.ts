import { type Page, expect, test } from '@playwright/test'

import { createOperationAndGoToMembers, createOrgAndEnter, loginAsNewUser } from './test-helpers'

// Lots d'import.

const GEOJSON_CONTENT = JSON.stringify({
	type: 'FeatureCollection',
	features: [
		{
			type: 'Feature',
			properties: { name: 'PEI Mairie', type_pei: 'PI' },
			geometry: { type: 'Point', coordinates: [2.35, 48.85] },
		},
		{
			type: 'Feature',
			properties: { name: 'PEI Ecole', type_pei: 'PI' },
			geometry: { type: 'Point', coordinates: [2.36, 48.86] },
		},
		{
			type: 'Feature',
			properties: { name: 'Bouche incendie', type_pei: 'BI' },
			geometry: { type: 'Point', coordinates: [2.37, 48.87] },
		},
		{
			type: 'Feature',
			properties: { name: 'Secteur Nord' },
			geometry: {
				type: 'Polygon',
				coordinates: [
					[
						[2.3, 48.8],
						[2.32, 48.8],
						[2.32, 48.82],
						[2.3, 48.82],
						[2.3, 48.8],
					],
				],
			},
		},
	],
})

// The import starts in the Calques tab's wizard, which hands a GeoJSON or KML
// file over to the lot wizard when "Des POI et des Zones" is chosen. The server's
// reading of the file is mocked: what is tested here is the lot, not GDAL.
async function importLot(page: Page, lotName: string) {
	await page.route('**/api/layer-import/summary', (route) =>
		route.fulfill({
			json: {
				stageId: '00000000-0000-4000-8000-000000000001',
				summary: {
					format: 'geojson',
					featureCount: 4,
					byGeometry: { point: 3, line: 0, polygon: 1 },
					validCount: 4,
					invalidCount: 0,
					attributes: ['name', 'type_pei'],
					crs: { name: 'WGS 84', epsg: 4326 },
					extent: [2.3, 48.8, 2.37, 48.87],
					inPerimeterCount: null,
					layerNames: ['points-eau'],
					asLinkedLayer: false,
				},
			},
		}),
	)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()
	await page.getByRole('button', { name: 'Importer un fichier' }).click()
	await page.getByTestId('layer-import-file').setInputFiles({
		name: 'points-eau.geojson',
		mimeType: 'application/geo+json',
		buffer: Buffer.from(GEOJSON_CONTENT),
	})
	await page.getByRole('button', { name: 'Continuer' }).click()
	await page.getByRole('radio', { name: /Des POI et des Zones/ }).check()
	await page.getByRole('button', { name: 'Continuer' }).click()

	const dialog = page.getByRole('dialog')
	await expect(dialog.getByText("Rien n'est encore créé.", { exact: false })).toBeVisible()
	await expect(dialog.getByText("→ Points d'intérêt")).toBeVisible()
	await expect(dialog.getByText('→ Zones')).toBeVisible()
	await dialog.getByRole('button', { name: 'Continuer' }).click()
	await dialog.getByLabel('Nom du lot').fill(lotName)
	await expect(dialog.getByText('PI · 2 objets')).toBeVisible()
	await dialog.getByRole('button', { name: 'Importer 4 objets' }).click()
	await expect(dialog).toBeHidden()
	await expect(page.getByText(`Lot « ${lotName} » importé.`)).toBeVisible()

	// The lots are listed in the POI tab.
	await page.getByRole('link', { name: /^Points d'intérêt$/ }).click()
	await expect(page.getByText('Lots importés')).toBeVisible()
}

test('a lot: import from the Calques tab, then rename and delete it in the POI tab', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E Imports Org')
	await createOperationAndGoToMembers(page, 'E2E Imports Op')
	await importLot(page, 'Points d’eau Val')

	await expect(page.getByText('Points d’eau Val', { exact: true })).toBeVisible()
	await expect(page.getByText('3 points · 1 zone', { exact: false })).toBeVisible()

	// Rename.
	await page.getByRole('button', { name: 'Actions du lot' }).click()
	await page.getByRole('menuitem', { name: 'Renommer' }).click()
	const renameDialog = page.getByRole('dialog')
	await expect(renameDialog).toBeVisible()
	await renameDialog.getByLabel('Nom du lot').fill('Points d’eau renommés')
	await renameDialog.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByText('Points d’eau renommés', { exact: true })).toBeVisible()

	// Delete (clean split: nothing referenced yet).
	await page.getByRole('button', { name: 'Actions du lot' }).click()
	await page.getByRole('menuitem', { name: 'Supprimer le lot…' }).click()
	const deleteDialog = page.getByRole('alertdialog')
	await expect(deleteDialog).toBeVisible()
	await expect(deleteDialog.getByText('seront supprimés', { exact: false })).toBeVisible()
	await expect(deleteDialog.getByText('4', { exact: true })).toBeVisible()
	await deleteDialog.getByRole('button', { name: 'Supprimer 4 objets' }).click()
	await expect(page.getByText('Aucun import pour cette opération.')).toBeVisible()
})

test('a lot in the POI tab: the eye hides it, archiving moves it to the archived list', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E Imports Popover Org')
	await createOperationAndGoToMembers(page, 'E2E Imports Popover Op')
	await importLot(page, 'Lot popover')

	// The eye hides the lot locally: no server round-trip, no archived badge.
	await page.getByRole('button', { name: 'Masquer le lot Lot popover' }).click()
	await expect(page.getByRole('button', { name: 'Afficher le lot Lot popover' })).toBeVisible()

	// Archiving is shared, in base: the lot moves to the collapsed archived list.
	await page.getByRole('button', { name: 'Actions du lot' }).click()
	await page.getByRole('menuitem', { name: 'Archiver le lot' }).click()
	await expect(page.getByText('1 lot archivé')).toBeVisible()
	await page.getByRole('button', { name: '1 lot archivé' }).click()
	await expect(page.getByRole('button', { name: 'Désarchiver' })).toBeVisible()
})
