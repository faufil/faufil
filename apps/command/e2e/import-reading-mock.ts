import type { Page } from '@playwright/test'

// The server's reading of an import source, mocked: these scenarios test the wizards,
// not GDAL (the API's integration tests read real files and addresses). `/summary`
// answers the counts of `collection`, `/features` hands it to the POI and Zones lot.
interface Collection {
	type: string
	features: { properties: Record<string, unknown>; geometry: { type: string } }[]
}

export async function mockImportReading(
	page: Page,
	collection: Collection,
	summary: { format?: string; layerNames?: string[]; validCount?: number } = {},
) {
	const count = (type: string) => collection.features.filter((f) => f.geometry.type === type).length
	await page.route('**/api/layer-import/summary', (route) =>
		route.fulfill({
			json: {
				stageId: '00000000-0000-4000-8000-000000000001',
				summary: {
					format: summary.format ?? 'geojson',
					featureCount: collection.features.length,
					byGeometry: {
						point: count('Point'),
						line: count('LineString'),
						polygon: count('Polygon'),
					},
					validCount: summary.validCount ?? collection.features.length,
					invalidCount: 0,
					attributes: Object.keys(collection.features[0]?.properties ?? {}),
					crs: { name: 'WGS 84', epsg: 4326 },
					extent: [2.3, 48.8, 2.37, 48.87],
					inPerimeterCount: null,
					layerNames: summary.layerNames ?? ['points-eau'],
					asLinkedLayer: (summary.validCount ?? 0) > 2000,
				},
			},
		}),
	)
	await page.route('**/api/layer-import/features', (route) => route.fulfill({ json: collection }))
}
