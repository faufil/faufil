// 20 000 points: playing and dragging the cursor keep the frames short. The numbers go
// to the report (annotations) and into the PR; the bound only catches a page that freezes.
import { expect, test } from '@playwright/test'

import { parisMidnight } from './paris-time'
import { DAY, MINUTE, type Row, insert, seed } from './phone-replay-seed'

test.use({ locale: 'fr-FR', timezoneId: 'Europe/Paris' })
test.setTimeout(300_000)
const SLOW = { timeout: 60_000 }
test('rejeu de 20 000 points, lecture et curseur fluides', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	const seeded = await seed(page)
	const start = parisMidnight() - 2 * DAY + 8 * 60 * MINUTE
	const rows: Row[] = Array.from({ length: 20_000 }, (_, i) => {
		const time = start + i * 1000
		const held = i % 600 >= 480 // two minutes in ten sent in one batch
		return {
			at: time,
			received: held ? start + (Math.floor(i / 600) * 600 + 600) * 1000 : time + 800,
			lat: 44.86 + 0.02 * Math.sin(i / 3000),
			lon: 5.83 + 0.03 * Math.cos(i / 3000),
			accuracy: 5 + (i % 9),
			battery: Math.round(95 - (i / 20_000) * 30),
		}
	})
	insert(rows, seeded)
	await page.goto(seeded.listUrl)
	await page.getByRole('row').nth(2).getByRole('link').click()
	const slider = page.getByRole('slider', { name: 'Curseur' })
	await expect(slider).toBeVisible(SLOW)

	const measure = (ms: number) =>
		page.evaluate(
			(duration) =>
				new Promise<number[]>((resolve) => {
					const deltas: number[] = []
					let last = performance.now()
					const end = last + duration
					requestAnimationFrame(function frame(now) {
						deltas.push(now - last)
						last = now
						if (now < end) requestAnimationFrame(frame)
						else resolve(deltas)
					})
				}),
			ms,
		)
	const stats = (deltas: number[]) => {
		const sorted = [...deltas].sort((a, b) => a - b)
		const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0
		return { frames: deltas.length, p95: Math.round(p95), max: Math.round(sorted.at(-1) ?? 0) }
	}

	await page.getByRole('button', { name: '×960' }).click()
	await page.getByRole('button', { name: 'Lire' }).click()
	const playing = stats(await measure(3000))
	await page.getByRole('button', { name: 'Mettre en pause' }).click()

	const box = (await slider.boundingBox()) as {
		x: number
		y: number
		width: number
		height: number
	}
	const y = box.y + box.height / 2
	await page.mouse.move(box.x + 5, y)
	await page.mouse.down()
	const dragging = measure(2000)
	await page.mouse.move(box.x + box.width - 5, y, { steps: 60 })
	const dragged = stats(await dragging)
	await page.mouse.up()

	test
		.info()
		.annotations.push(
			{ type: 'lecture ×960', description: JSON.stringify(playing) },
			{ type: 'curseur glissé', description: JSON.stringify(dragged) },
		)
	console.log('20 000 points', { playing, dragged })
	expect(playing.p95).toBeLessThan(100)
	expect(dragged.p95).toBeLessThan(100)
})
