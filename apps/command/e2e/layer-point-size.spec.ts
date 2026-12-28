import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser, pinMapViewport } from './test-helpers'

// Planche v3-classes-taille — « Taille des points » selon
// un attribut nombre, combined with a color by class and a label on the same
// Calque, read back from MapLibre; a small point on a large one stays clickable.
test.use({ locale: 'fr-FR' })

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
const FIXTURE = path.join(__dirname, 'fixtures/points-eau-capacite.geojson')
const LAYER = 'points-eau-capacite'

function hasGdal(): boolean {
	try {
		execFileSync('ogrinfo', ['--version'], { stdio: 'ignore' })
		return true
	} catch {
		return false
	}
}

interface Drawn {
	radius: number
	color: string
	label: string
	selected: boolean
}

type MapHandle = {
	getLayer: (id: string) => unknown
	queryRenderedFeatures: (options: { layers: string[] }) => {
		properties: Record<string, unknown>
	}[]
	project: (lngLat: [number, number]) => { x: number; y: number }
}

// Name → how each disc is drawn, whichever side of the settings' veil.
function drawnDiscs(page: Page): Promise<Record<string, Drawn>> {
	return page.evaluate(() => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & { __maplibre?: MapHandle })
			| null
		const map = container?.__maplibre
		if (!map) return {}
		const layers = ['layer-objects-disc', 'layer-objects-disc-focus'].filter((id) =>
			map.getLayer(id),
		)
		const drawn: Record<string, Drawn> = {}
		for (const { properties: p } of map.queryRenderedFeatures({ layers })) {
			drawn[String(p.name)] = {
				radius: Number(p.radius),
				color: String(p.color),
				label: String(p.label),
				selected: p.selected === true,
			}
		}
		return drawn
	})
}

async function clickLngLat(page: Page, lngLat: [number, number]) {
	const at = await page.evaluate((target) => {
		const container = document.querySelector('.maplibregl-map') as HTMLElement & {
			__maplibre: MapHandle
		}
		const box = container.getBoundingClientRect()
		const point = container.__maplibre.project(target)
		return { x: box.left + point.x, y: box.top + point.y }
	}, lngLat)
	await page.mouse.move(at.x, at.y, { steps: 5 })
	await page.mouse.click(at.x, at.y)
}

test('size, color and label combine on one Calque; a small point stays clickable', async ({
	page,
}) => {
	test.skip(!hasGdal(), 'the server reads sources with GDAL (ogrinfo not found)')
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Taille Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Taille Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()

	await page.getByRole('button', { name: 'Importer un fichier' }).click()
	await page.getByTestId('layer-import-file').setInputFiles(FIXTURE)
	await expect(page.getByTestId('import-summary')).toContainText('6')
	await page.getByRole('button', { name: 'Continuer' }).click()
	await page.getByRole('button', { name: 'Importer 6 objets' }).click()
	await expect(page.getByTestId('layer-import-wizard')).toBeHidden()

	const panel = page.getByTestId('layers-panel')
	await panel.getByRole('button', { name: `Actions pour « ${LAYER} »` }).click()
	await page.getByRole('menuitem', { name: 'Réglages et style' }).click()
	await page.getByTestId('layer-label-setting').getByRole('button', { name: 'Attribut' }).click()
	const color = page.getByTestId('layer-color-setting')
	await color.getByRole('button', { name: 'Selon un attribut' }).click()
	await color.getByRole('combobox').first().selectOption('type')
	const size = page.getByTestId('layer-size-setting')
	await size.getByRole('button', { name: 'Selon un attribut' }).click()
	await expect(size.getByRole('combobox')).toHaveValue('capacite')
	// The settings preview the style: the capture is the planche's layout.
	await expect.poll(async () => Object.keys(await drawnDiscs(page)).length).toBe(6)
	await page.mouse.move(700, 500)
	await size.scrollIntoViewIfNeeded()
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'v3-classes-taille.png') })
	await page.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(page.getByTestId('layer-settings')).toBeHidden()

	// Assert on the snapshot the poll saw: a second read can catch the map half redrawn.
	let drawn: Awaited<ReturnType<typeof drawnDiscs>> = {}
	await expect
		.poll(async () => {
			drawn = await drawnDiscs(page)
			return Object.keys(drawn).length
		})
		.toBe(6)
	// The area follows the value: 400 is four times 100, its radius twice as large.
	expect(drawn['Bassin Nord']?.radius).toBe(22)
	expect(drawn['Citerne des Vernes']?.radius).toBe(11)
	// No value: the small radius.
	expect(drawn.Puits?.radius).toBe(5)
	// Color by type, label by name, on the same discs.
	expect(drawn['Citerne des Vernes']?.color).toBe(drawn['Citerne du Grand Large']?.color)
	expect(drawn['Citerne des Vernes']?.color).not.toBe(drawn['Poteau La Rize']?.color)
	for (const [name, disc] of Object.entries(drawn)) expect(disc.label).toBe(name)

	// « Poteau Nord » (25) sits on « Bassin Nord » (400): a click on it selects it.
	await clickLngLat(page, [2.35232, 48.8566])
	await expect.poll(async () => (await drawnDiscs(page))['Poteau Nord']?.selected).toBe(true)
	expect((await drawnDiscs(page))['Bassin Nord']?.selected).toBe(false)
})
