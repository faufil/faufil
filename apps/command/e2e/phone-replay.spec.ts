import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { type Page, expect, test } from '@playwright/test'

import { parisMidnight } from './paris-time'
import { DAY, MINUTE, seed } from './phone-replay-seed'

// The Suivis of a phone and the replay of one, on the invented Suivis of
// `phone-replay-seed.ts`. Captures are compared by hand with
// docs/design-refs/2601-rejeu-suivi/renders/01 and 02.
test.use({ locale: 'fr-FR', timezoneId: 'Europe/Paris' })
test.setTimeout(300_000)
const SLOW = { timeout: 60_000 }
const CAPTURE_DIR = path.resolve(__dirname, '../../../docs/design-refs/2601-rejeu-suivi/impl')

const MODES = [
	{ name: 'clair', theme: 'light', language: 'fr' },
	{ name: 'sombre', theme: 'dark', language: 'fr' },
	{ name: 'en', theme: 'light', language: 'en' },
] as const

test('Suivis d’un téléphone et rejeu d’un Suivi', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	const seeded = await seed(page)

	for (const mode of MODES) {
		await page.evaluate(
			([theme, language]) => {
				window.localStorage.setItem('faufil-theme', theme)
				window.localStorage.setItem('faufil-language', language)
			},
			[mode.theme, mode.language] as const,
		)
		for (const width of [1440, 1024]) {
			await page.setViewportSize({ width, height: 900 })
			await page.goto(seeded.listUrl)
			const rows = page.getByRole('row')
			await expect(rows).toHaveCount(6, SLOW)
			await capture(page, `02-suivis-${width}-${mode.name}`)

			await rows.nth(1).getByRole('link').click()
			await expect(page).toHaveURL(/from=.*to=/)
			await expect(page.getByRole('heading', { level: 3 }).first()).toBeVisible(SLOW)
			// The cursor at 11:10, as in the mockup: every row and the map read it.
			const progress = mode.language === 'fr' ? 'Avancement de la lecture' : 'Playback position'
			const at = parisMidnight() - DAY + (11 * 60 + 10) * MINUTE
			await page.getByRole('slider', { name: progress }).fill(String(at))
			await page.waitForTimeout(2500) // map tiles
			await capture(page, `01-rejeu-${width}-${mode.name}`)
		}
	}

	// French checks, after the captures: the cursor, the raw data, the export.
	await page.evaluate(() => window.localStorage.setItem('faufil-language', 'fr'))
	await page.reload()
	const episode = page.getByRole('button', { name: /Aucun point pendant/ })
	await episode.click()
	await expect(episode).toHaveAttribute('aria-current', 'true')
	await expect(page.getByText(/^Reçu à /)).toBeVisible()
	const download = page.waitForEvent('download')
	await page.getByRole('button', { name: 'Exporter' }).click()
	expect((await download).suggestedFilename()).toMatch(/^suivi-\d{4}-\d{2}-\d{2}\.csv$/)
	// The episode opens the 15-minute zoom; the cursor reads every row.
	await expect(page.getByRole('button', { name: '15 min', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true',
	)
	await expect(page.getByRole('slider', { name: 'Curseur' })).toHaveAttribute(
		'aria-valuetext',
		'10:53:00',
	)
	await expect(page.getByText('7 min de retard')).toHaveCount(0) // 09:52 is outside the zoom
	await page.getByRole('button', { name: 'Tout', exact: true }).click()
	await expect(page.getByText('7 min de retard')).toBeVisible()
	await page.getByText('Données brutes').click()
	await expect(page.getByText('Journal de diagnostic remonté')).toBeVisible(SLOW)
})

async function capture(page: Page, name: string) {
	await page.waitForTimeout(300)
	await page.screenshot({
		path: path.join(CAPTURE_DIR, `${name}.png`),
		fullPage: true,
		animations: 'disabled',
	})
	const results = await new AxeBuilder({ page }).exclude('.maplibregl-map').analyze()
	expect(
		results.violations.map(
			(violation) =>
				`${name} ${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
		),
	).toEqual([])
}
