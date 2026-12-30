import { expect, test } from '@playwright/test'

import { openReplay, setUpReplayOperation, trackReplayRequests } from './replay-helpers'

// The map follows the drag itself: the history is loaded once for the session,
// so a new instant costs no request and nothing waits for the release. The Moyen's only
// sample is near the live end: hidden at the start of the bar, shown before the release.
test('during a drag, the marker moves before the pointer is released', async ({ page }) => {
	const { operationId } = await setUpReplayOperation(page)
	const box = await openReplay(page, operationId)
	// The Operation's only Moyen (the marker doesn't carry its name as text).
	const marker = page.getByTestId('asset-marker')

	const y = box.y + box.height / 2
	await page.mouse.move(box.x + box.width * 0.01, y)
	await page.mouse.down()
	await page.mouse.move(box.x + box.width * 0.02, y)
	await expect(page.getByTestId('replay-loading')).toHaveCount(0, { timeout: 10_000 })
	await expect(marker).toHaveCount(0)

	// Past the right end: the slider clamps to its max, after the only sample.
	await page.mouse.move(box.x + box.width * 1.05, y, { steps: 20 })
	await expect(marker).toBeVisible()
	await page.mouse.up()
})

// After the session's one load, playing back reads the history client-side:
// not a single `replay.` request leaves the browser while it runs. ×4 for one second
// of the page's paused clock (`runFor`), not of real time, which a loaded CI stretched to 9 s.
test('animated playback sends no replay request after the first load', async ({ page }) => {
	const { operationId } = await setUpReplayOperation(page)
	const counts = trackReplayRequests(page)
	await page.clock.install()
	const firstLoad = page.waitForResponse((response) => response.url().includes('replay.track'))
	await openReplay(page, operationId)
	await (await firstLoad).finished()
	await page.getByRole('button', { name: '×4', exact: true }).click()
	await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100)) // a past target throws
	await page.getByRole('button', { name: 'Lecture' }).click()
	const afterLoad = counts.replay
	expect(counts.track).toBe(1)
	await page.clock.runFor(1_000)
	await expect(page.getByTestId('replay-loading')).toHaveCount(0)
	await page.getByRole('button', { name: 'Pause' }).click()
	expect(counts.replay).toBe(afterLoad)
})

// One load per replay session, whatever the scrubbing inside it. The
// session opens with the tab (the activity strip needs the history while live); going
// back to live opens a second, independent one.
test('a replay session loads its history exactly once', async ({ page }) => {
	const { operationId } = await setUpReplayOperation(page)
	const counts = trackReplayRequests(page)
	const box = await openReplay(page, operationId)

	await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2)
	await expect(page.getByTestId('replay-loading')).toHaveCount(0, { timeout: 10_000 })
	// Clear of the right end: the bar spans only seconds, and a click within 1.5 s of the
	// live edge counts as going back to live, which rightly opens a new session.
	for (const ratio of [0.2, 0.6, 0.5, 0.3]) {
		await page.mouse.click(box.x + box.width * ratio, box.y + box.height / 2)
	}
	expect(counts.track).toBe(1)

	await page.getByRole('button', { name: 'Revenir au direct' }).click()
	await page.mouse.click(box.x + box.width * 0.4, box.y + box.height / 2)
	await expect(page.getByTestId('replay-loading')).toHaveCount(0, { timeout: 10_000 })
	expect(counts.track).toBe(2)
})

type Box = { x: number; y: number; width: number; height: number }
function overlaps(a: Box, b: Box): boolean {
	return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

// The « Position au » banner sits top centre: none of the map's own buttons
// (Affichage de la carte, Calques, zoom) may cover it, in the past or live.
test('the Rejeu banner is not covered by the map buttons', async ({ page }) => {
	const { operationId } = await setUpReplayOperation(page)
	const box = await openReplay(page, operationId)
	const banner = page.getByTestId('replay-banner')
	await expect(banner).toContainText('En direct')

	await page.mouse.click(box.x + box.width * 0.3, box.y + box.height / 2)
	await expect(banner).toContainText('Position au')
	await expect(banner.getByRole('button', { name: 'Revenir au direct' })).toBeVisible()

	const bannerBox = await banner.boundingBox()
	if (!bannerBox) throw new Error('the Rejeu banner has no bounding box')
	const controls = [
		page.getByRole('button', { name: 'Affichage de la carte' }),
		...(await page.getByRole('button', { name: 'Calques', exact: true }).all()),
		page.locator('.maplibregl-ctrl-top-right'),
	]
	for (const control of controls) {
		const controlBox = await control.first().boundingBox()
		if (controlBox) expect(overlaps(bannerBox, controlBox)).toBe(false)
	}
})
