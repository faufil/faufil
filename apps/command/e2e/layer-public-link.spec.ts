import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// The public link shows the Calques on by default, with a
// read-only legend, and never receives one hidden by default. The capture is
// compared by hand with docs/design-refs/1514-calques-cartographie/renders/
// 09-lien-public.png before the PR (see the PR body).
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

test.use({ locale: 'fr-FR' })

const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`

// A tRPC mutation from the signed-in page, so its session cookie is sent.
async function mutate<T>(page: Page, procedure: string, input: unknown): Promise<T> {
	const result = await page.evaluate(
		async ([url, name, body]) => {
			const response = await fetch(`${url}/trpc/${name}`, {
				method: 'POST',
				credentials: 'include',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body),
			})
			return { status: response.status, json: await response.json() }
		},
		[API_URL, procedure, input] as const,
	)
	expect(result.status, `${procedure}: ${JSON.stringify(result.json)}`).toBe(200)
	return result.json.result.data as T
}

type Ring = [number, number][]
const square = (lon: number, lat: number, size: number): Ring => [
	[lon, lat],
	[lon + size, lat],
	[lon + size, lat - size * 0.7],
	[lon, lat - size * 0.7],
	[lon, lat],
]

test('the public link shows the Calques on by default with their legend', async ({
	page,
	browser,
}) => {
	await loginAsNewUser(page)
	const { organizationId } = await createOrgAndEnter(page, 'E2E Public Layers Org')
	const operation = await mutate<{ id: string }>(page, 'operation.create', {
		name: 'Comptage Wetlands, Grand Parc Miribel-Jonage',
		owningOrganizationId: organizationId,
		type: 'TRAINING',
	})
	const operationId = operation.id
	// A Périmètre, so the map frames the Calques (they don't count for framing).
	await mutate(page, 'operation.update', {
		id: operationId,
		perimeter: { west: 4.9, south: 45.74, east: 5.12, north: 45.88 },
	})
	const createLayer = (name: string, color: string, defaultVisible = true) =>
		mutate<{ id: string }>(page, 'layer.create', { operationId, name, color, defaultVisible })
	const sectors = await createLayer('Secteurs de comptage', '#6d28d9')
	const access = await createLayer('Accès', '#a16207')
	const water = await createLayer("Points d'eau du massif", '#0f766e')
	const draft = await createLayer('Brouillon interne', '#be185d', false)

	await mutate(page, 'layer.createFeature', {
		layerId: sectors.id,
		name: 'Secteur ouest',
		geometry: { type: 'Polygon', coordinates: [square(4.93, 45.83, 0.03)] },
	})
	await mutate(page, 'layer.createFeature', {
		layerId: sectors.id,
		name: 'Secteur sud',
		geometry: { type: 'Polygon', coordinates: [square(4.99, 45.78, 0.035)] },
	})
	await mutate(page, 'layer.createFeature', {
		layerId: access.id,
		name: 'Chemin du Fontanil',
		geometry: {
			type: 'LineString',
			coordinates: [
				[4.95, 45.86],
				[4.99, 45.83],
				[5.0, 45.81],
			],
		},
	})
	for (const [lon, lat] of [
		[5.05, 45.82],
		[5.04, 45.79],
		[5.07, 45.8],
	] as const) {
		await mutate(page, 'layer.createFeature', {
			layerId: water.id,
			geometry: { type: 'Point', coordinates: [lon, lat] },
		})
	}
	await mutate(page, 'layer.createFeature', {
		layerId: draft.id,
		name: 'Zone de test',
		geometry: { type: 'Polygon', coordinates: [square(4.97, 45.84, 0.02)] },
	})

	const link = await mutate<{ secret: string }>(page, 'operationPublicLink.create', {
		operationId,
		label: 'Mairie',
	})

	// The visitor has no session of their own (a signed-in account keeps its own).
	const visitorContext = await browser.newContext({
		locale: 'fr-FR',
		viewport: { width: 1440, height: 900 },
	})
	const visitor = await visitorContext.newPage()
	await visitor.goto(`/p/${operationId}#${link.secret}`)

	const legend = visitor.getByRole('region', { name: 'Calques' })
	await expect(legend).toBeVisible({ timeout: 20_000 })
	for (const name of ['Secteurs de comptage', 'Accès', "Points d'eau du massif"]) {
		await expect(legend.getByText(name, { exact: true })).toBeVisible()
	}
	await expect(legend.getByText('Brouillon interne')).toHaveCount(0)
	// Not even in what the visitor's browser receives (same session as the page).
	const wire = await visitor.evaluate(
		async ([url, id]) => {
			const input = encodeURIComponent(JSON.stringify({ operationId: id }))
			const response = await fetch(`${url}/trpc/layer.tree?input=${input}`, {
				credentials: 'include',
			})
			return response.text()
		},
		[API_URL, operationId] as const,
	)
	expect(wire).toContain('Secteurs de comptage')
	expect(wire).not.toContain('Brouillon interne')
	expect(wire).not.toContain('Zone de test')

	// No action on the tree: no Calques button on the map.
	await expect(visitor.getByTestId('map-layers-trigger')).toHaveCount(0)

	// Let the map settle on its tiles before the capture.
	await visitor.waitForTimeout(2_000)
	await visitor.screenshot({ path: path.join(CAPTURE_DIR, '09-lien-public.png') })
	await visitorContext.close()
})
