import path from 'node:path'
import { deflateSync } from 'node:zlib'
import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser, pinMapViewport } from './test-helpers'

// An Image calée: dropped in the import wizard, placed by
// hand on the map, saved by its corners. The capture is compared by hand against
// docs/design-refs/1514-calques-cartographie/renders/08-image-calee.png.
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

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
	return c >>> 0
})

function crc32(bytes: Buffer): number {
	let c = 0xffffffff
	for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] as number) ^ (c >>> 8)
	return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
	const length = Buffer.alloc(4)
	length.writeUInt32BE(data.length)
	const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
	const crc = Buffer.alloc(4)
	crc.writeUInt32BE(crc32(body))
	return Buffer.concat([length, body, crc])
}

// An RGB PNG whose pixels come from `color(x, y)`; `level` 0 keeps noise at full size.
function png(
	width: number,
	height: number,
	color: (x: number, y: number) => [number, number, number],
	level = 6,
): Buffer {
	const header = Buffer.alloc(13)
	header.writeUInt32BE(width, 0)
	header.writeUInt32BE(height, 4)
	header.set([8, 2, 0, 0, 0], 8)
	const rows = Buffer.alloc((width * 3 + 1) * height)
	for (let y = 0; y < height; y++) {
		const row = y * (width * 3 + 1)
		for (let x = 0; x < width; x++) rows.set(color(x, y), row + 1 + x * 3)
	}
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk('IHDR', header),
		chunk('IDAT', deflateSync(rows, { level })),
		chunk('IEND', Buffer.alloc(0)),
	])
}

// A site plan: paper, a grid, a path and a car park.
function sitePlan(): Buffer {
	return png(1240, 877, (x, y) => {
		if (Math.abs(y - (877 - x * 0.6)) < 6) return [178, 120, 70]
		if (x > 780 && x < 960 && y > 520 && y < 650) return [150, 190, 130]
		if (x % 62 < 2 || y % 62 < 2) return [196, 186, 160]
		return [246, 240, 222]
	})
}

async function enterCalques(page: Page) {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, `E2E Image Org ${crypto.randomUUID().slice(0, 8)}`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Image Op ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await pinMapViewport(page)
	await openCalques(page)
}

async function openCalques(page: Page) {
	const rail = page.locator('nav').filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })
	await rail.getByRole('link', { name: /^Calques$/ }).click()
	await expect(page.getByTestId('layers-panel')).toBeVisible()
}

async function dropImage(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
	await page.getByRole('button', { name: 'Importer un fichier' }).click()
	await page.getByTestId('layer-import-file').setInputFiles(file)
	await expect(page.getByTestId('image-placement-panel')).toBeVisible()
	await expect.poll(() => imageCorners(page, 'image-placement-source')).not.toBeNull()
}

type Corners = [number, number][]

// The corners MapLibre draws an image source at, or null when it is not on the map.
function imageCorners(page: Page, sourceId: string): Promise<Corners | null> {
	return page.evaluate((id) => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & {
					__maplibre?: { getSource: (id: string) => { coordinates?: Corners } | undefined }
			  })
			| null
		return container?.__maplibre?.getSource(id)?.coordinates ?? null
	}, sourceId)
}

// The corners once the last move of a drag has reached the map: under load a
// render can lag, so the same answer is wanted three times in a row.
async function settledCorners(page: Page): Promise<Corners> {
	const read = async () => {
		await page.evaluate(
			() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
		)
		return JSON.stringify(await imageCorners(page, 'image-placement-source'))
	}
	let previous = await read()
	let same = 0
	while (same < 2) {
		await page.waitForTimeout(150)
		const current = await read()
		same = current === previous ? same + 1 : 0
		previous = current
	}
	return JSON.parse(previous) as Corners
}

async function savedImageSource(page: Page): Promise<string> {
	return page.evaluate(() => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & { __maplibre?: { getStyle: () => { sources: Record<string, unknown> } } })
			| null
		const ids = Object.keys(container?.__maplibre?.getStyle().sources ?? {})
		return ids.find((id) => /^map-image-.+-source$/.test(id)) ?? ''
	})
}

async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }) {
	await page.mouse.move(from.x, from.y)
	await page.mouse.down()
	await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 20 })
	await page.mouse.up()
}

// After a reload, the image is served back and drawn at the corners it was confirmed at.
async function expectSavedAfterReload(page: Page, name: string, placed: Corners) {
	await page.reload()
	await openCalques(page)
	await expect(page.getByTestId('layers-panel').getByText(name, { exact: true })).toBeVisible()
	await expect.poll(() => savedImageSource(page), { timeout: 30_000 }).not.toBe('')
	const saved = (await imageCorners(page, await savedImageSource(page))) as Corners
	saved.forEach(([lon, lat], index) => {
		expect(lon).toBeCloseTo((placed[index] as [number, number])[0], 9)
		expect(lat).toBeCloseTo((placed[index] as [number, number])[1], 9)
	})
}

function centreOf(box: { x: number; y: number; width: number; height: number }) {
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('place an image by hand, and find it where it was put after a reload', async ({ page }) => {
	await enterCalques(page)
	await dropImage(page, { name: 'plan-du-parc.png', mimeType: 'image/png', buffer: sitePlan() })
	const panel = page.getByTestId('image-placement-panel')
	await expect(panel).toContainText('plan-du-parc.png · 1240 × 877 px')
	const initial = await settledCorners(page)

	// Move it by its middle, pull a corner, turn it by its handle.
	const map = (await page.locator('.maplibregl-canvas').boundingBox()) as {
		x: number
		y: number
		width: number
		height: number
	}
	await drag(page, centreOf(map), { x: 60, y: 30 })
	const moved = await settledCorners(page)
	expect(moved[0][0]).toBeGreaterThan(initial[0][0])

	// The bottom-right corner, pulled in: the top-left one stays put.
	const corner = page.getByLabel('Agrandir').nth(2)
	await drag(page, centreOf((await corner.boundingBox()) as never), { x: -140, y: -100 })
	const scaled = await settledCorners(page)
	expect(scaled[0][0]).toBeCloseTo(moved[0][0], 6)
	expect(scaled[2][0]).toBeLessThan(moved[2][0])
	await drag(page, centreOf((await page.getByLabel('Tourner').boundingBox()) as never), {
		x: 60,
		y: 0,
	})
	const turned = await settledCorners(page)
	// Turned clockwise: the top-left corner now sits west of where it was, the top-right lower.
	expect(turned[1][1]).toBeLessThan(scaled[1][1])
	await expect(panel.getByLabel('Opacité · 55 %')).toBeVisible()
	await panel.getByLabel('Nom').fill('Plan du parc')
	await page.screenshot({ path: path.join(CAPTURE_DIR, '08-image-calee.png') })

	const placed = await settledCorners(page)
	await panel.getByRole('button', { name: 'Valider le calage' }).click()
	await expect(panel).toBeHidden()
	const tree = page.getByTestId('layers-panel')
	await expect(tree.getByText('Plan du parc')).toBeVisible()

	await expectSavedAfterReload(page, 'Plan du parc', placed)
})

test('a 15 MB image goes through, and stays where it was put', async ({ page }) => {
	test.setTimeout(120_000)
	await enterCalques(page)
	// Noise does not compress: 2560 × 2100 RGB is over 15 MiB.
	const noise = png(2560, 2100, (x, y) => [(x * 7 + y * 13) % 256, (x * y) % 256, (x ^ y) % 256], 0)
	expect(noise.length).toBeGreaterThan(15 * 1024 * 1024)
	await dropImage(page, { name: 'scan.png', mimeType: 'image/png', buffer: noise })
	const placed = await settledCorners(page)
	await page
		.getByTestId('image-placement-panel')
		.getByRole('button', { name: 'Valider le calage' })
		.click()
	await expect(page.getByTestId('layers-panel').getByText('scan', { exact: true })).toBeVisible({
		timeout: 60_000,
	})
	await expectSavedAfterReload(page, 'scan', placed)
})
