import { type Page, expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// The « 3D » button of the desktop map: one state, 2D always flat and 3D always tilted,
// and the map tilts only once the relief has arrived. The relief tiles are the real ones
// (Mapterhorn) unless a test cuts them off.

interface MapHandle {
	getPitch: () => number
	getBearing: () => number
	getCenter: () => { lng: number; lat: number }
	getZoom: () => number
}

async function camera(page: Page) {
	// The handle is set once the map has mounted, so after a reload it comes a moment later.
	await page.waitForFunction(
		() => '__maplibre' in (document.querySelector('.maplibregl-map') ?? {}),
	)
	return page.evaluate(() => {
		const container = document.querySelector('.maplibregl-map') as
			| (HTMLElement & { __maplibre?: MapHandle })
			| null
		const map = container?.__maplibre
		if (!map) throw new Error('no map handle (dev build only)')
		const center = map.getCenter()
		return {
			pitch: map.getPitch(),
			bearing: map.getBearing(),
			lng: center.lng,
			lat: center.lat,
			zoom: map.getZoom(),
		}
	})
}

// Org, Operation, then the map pinned over the Diois, where the relief shows.
async function openMap(page: Page) {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const orgName = `E2E 3D Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()
	const opName = `E2E 3D Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	const pinned = new URL(page.url())
	pinned.searchParams.set('lat', '44.68')
	pinned.searchParams.set('lon', '5.42')
	pinned.searchParams.set('zoom', '12')
	await page.goto(pinned.toString())
	await page.locator('.maplibregl-ctrl-zoom-in').waitFor({ state: 'visible' })
}

// A right-button drag straight up: in MapLibre, this tilts the map.
async function rightDragUp(page: Page) {
	const box = await page.locator('.maplibregl-canvas').boundingBox()
	if (!box) throw new Error('map not measurable')
	const x = box.x + box.width / 2
	const y = box.y + box.height / 2
	await page.mouse.move(x, y)
	await page.mouse.down({ button: 'right' })
	await page.mouse.move(x + 120, y - 150, { steps: 20 })
	await page.mouse.up({ button: 'right' })
}

async function rightDragDown(page: Page) {
	const box = await page.locator('.maplibregl-canvas').boundingBox()
	if (!box) throw new Error('map not measurable')
	const x = box.x + box.width / 2
	const y = box.y + box.height / 3
	await page.mouse.move(x, y)
	await page.mouse.down({ button: 'right' })
	await page.mouse.move(x, y + 300, { steps: 20 })
	await page.mouse.up({ button: 'right' })
}

const capture = async (page: Page, file: string) => {
	await page.waitForTimeout(1500)
	await page.screenshot({ path: test.info().outputPath(`${file}.png`) })
	if (process.env.CAPTURE_DIR)
		await page.screenshot({ path: `${process.env.CAPTURE_DIR}/${file}.png` })
}

test('2D stays flat, 3D tilts once the relief is there and stays tilted', async ({ page }) => {
	test.setTimeout(120_000)
	await openMap(page)

	// 2D: a right drag turns the map without tilting it.
	await rightDragUp(page)
	await expect.poll(async () => (await camera(page)).bearing).not.toBe(0)
	expect((await camera(page)).pitch).toBe(0)
	await page.keyboard.press('Shift+ArrowUp')
	expect((await camera(page)).pitch).toBe(0)

	const before = await camera(page)
	const toggle = page.getByRole('button', { name: 'Vue 3D' })
	await toggle.click()
	await expect(toggle).toHaveAttribute('aria-pressed', 'true')
	await expect.poll(async () => (await camera(page)).pitch, { timeout: 10_000 }).toBe(60)
	await expect(toggle).toHaveAttribute('aria-busy', 'false')
	const tilted = await camera(page)
	expect(tilted.bearing).toBeCloseTo(before.bearing, 3)
	expect(tilted.zoom).toBeCloseTo(before.zoom, 3)
	expect(tilted.lng).toBeCloseTo(before.lng, 4)
	expect(tilted.lat).toBeCloseTo(before.lat, 4)

	// 3D: no gesture lays it flat.
	await rightDragDown(page)
	await page.waitForTimeout(500)
	expect((await camera(page)).pitch).toBeGreaterThanOrEqual(30)

	// Rotation by 45° steps, then north up keeps the 3D view.
	await page.getByRole('button', { name: 'Revenir au nord' }).click()
	await expect.poll(async () => (await camera(page)).bearing).toBe(0)
	await page.getByRole('button', { name: 'Tourner la carte à gauche' }).click()
	await expect.poll(async () => (await camera(page)).bearing).toBe(-45)
	await page.getByRole('button', { name: 'Tourner la carte à droite' }).click()
	await expect.poll(async () => (await camera(page)).bearing).toBe(0)
	await page.getByRole('button', { name: 'Tourner la carte à droite' }).click()
	await expect.poll(async () => (await camera(page)).bearing).toBe(45)
	await page.getByRole('button', { name: 'Revenir au nord' }).click()
	await expect.poll(async () => (await camera(page)).bearing).toBe(0)
	expect((await camera(page)).pitch).toBeGreaterThanOrEqual(30)

	// « Relief », Escape closes it.
	const relief = page.getByRole('button', { name: 'Régler le relief' })
	await relief.click()
	await page.getByRole('slider', { name: /^Relief/ }).fill('2')
	await expect(page.getByText('×2', { exact: true })).toBeVisible()
	await capture(page, '02-vue-3d')
	await page.keyboard.press('Escape')
	await expect(page.getByRole('slider')).toHaveCount(0)
	await expect(relief).toBeFocused()

	// The 3D view is kept on the workstation, and loads the same way after a reload.
	await page.reload()
	await expect.poll(async () => (await camera(page)).pitch, { timeout: 10_000 }).toBe(60)

	// Back to 2D, flat again, and the right drag still cannot tilt it.
	await page.getByRole('button', { name: 'Vue 3D' }).click()
	await expect.poll(async () => (await camera(page)).pitch).toBe(0)
	await rightDragUp(page)
	await page.waitForTimeout(500)
	expect((await camera(page)).pitch).toBe(0)
	await expect(page.getByRole('button', { name: 'Tourner la carte à gauche' })).toHaveCount(0)
})

test('no relief server: the map stays in 2D and says so', async ({ page }) => {
	test.setTimeout(120_000)
	await openMap(page)
	await page.route(/mapterhorn/, (route) => route.abort())
	const toggle = page.getByRole('button', { name: 'Vue 3D' })
	await toggle.click()
	await expect(page.getByText('Relief indisponible')).toBeVisible({ timeout: 8000 })
	await expect(toggle).toHaveAttribute('aria-pressed', 'false')
	expect((await camera(page)).pitch).toBe(0)
})

test('nothing is asked of the relief server in 2D', async ({ page }) => {
	test.setTimeout(120_000)
	const asked: string[] = []
	page.on('request', (request) => {
		if (/mapterhorn/.test(request.url())) asked.push(request.url())
	})
	await openMap(page)
	await rightDragUp(page)
	await page.waitForTimeout(1000)
	expect(asked).toEqual([])
})

for (const mode of [
	{ theme: 'dark', language: 'fr', file: '05-sombre' },
	{ theme: 'light', language: 'en', file: '02-vue-3d-en' },
] as const) {
	test(`the 3D buttons, ${mode.theme} ${mode.language}`, async ({ page }) => {
		test.setTimeout(120_000)
		await openMap(page)
		await page.evaluate(
			([theme, language]) => {
				window.localStorage.setItem('faufil-theme', theme)
				window.localStorage.setItem('faufil-language', language)
				window.localStorage.setItem('faufil-map-terrain', 'true')
			},
			[mode.theme, mode.language] as const,
		)
		await page.reload()
		await expect.poll(async () => (await camera(page)).pitch, { timeout: 10_000 }).toBe(60)
		const label = mode.language === 'en' ? 'Adjust the terrain' : 'Régler le relief'
		await page.getByRole('button', { name: label }).click()
		await capture(page, mode.file)
	})
}
