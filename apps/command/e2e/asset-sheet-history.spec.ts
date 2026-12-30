import { type Page, expect, test } from '@playwright/test'

import { openOperation } from './open-operation'
import { assignCurrentUserToAsset, setUpOperationWithAssetAndPoi } from './test-helpers'

// « Historique » in the sheet of a Moyen: the day's statuses, the events
// with their filters, and where the Moyen was at the chosen event. Captures for the PR
// (maquette 2203, captures 08 and 09) in light, dark and English.

// Four readings a few seconds apart, moving north: the day's trace on the map.
async function reportWalk(page: Page, operationId: string): Promise<void> {
	const apiUrl = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`
	const statuses = await page.evaluate(
		async ([url, opId]) => {
			const results: number[] = []
			for (let k = 0; k < 4; k++) {
				const response = await fetch(`${url}/trpc/position.report`, {
					method: 'POST',
					credentials: 'include',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						operationId: opId,
						lat: 48.8566 + k * 0.002,
						lon: 2.3522 + k * 0.001,
						accuracy: 8,
						capturedAt: new Date().toISOString(),
					}),
				})
				results.push(response.status)
				await new Promise((resolve) => setTimeout(resolve, 1200))
			}
			return results
		},
		[apiUrl, operationId] as const,
	)
	expect(statuses).toEqual([200, 200, 200, 200])
}

const MODES = [
	{ name: 'clair', theme: 'light', language: 'fr', file: '08-historique' },
	{ name: 'sombre', theme: 'dark', language: 'fr', file: '08-historique-sombre' },
	{ name: 'en', theme: 'light', language: 'en', file: '08-historique-en' },
] as const

for (const mode of MODES) {
	test(`« Historique » of a Moyen's sheet, ${mode.name}`, async ({ page }) => {
		test.setTimeout(150_000)
		await page.setViewportSize({ width: 1440, height: 900 })
		const { assetName } = await setUpOperationWithAssetAndPoi(page)
		const operationId = page.url().match(/operations\/([0-9a-f-]{36})/)?.[1] as string
		expect(operationId).toBeTruthy()
		await assignCurrentUserToAsset(page, assetName)
		openOperation(operationId)
		await reportWalk(page, operationId)

		// A status changed from the sheet, after the last position.
		const row = page.getByTestId('asset-row').filter({ hasText: assetName })
		await row.hover()
		await row.getByRole('button', { name: `Actions du moyen ${assetName}` }).click()
		await page.getByRole('menuitem', { name: 'Voir la fiche' }).click()
		const sheet = page.getByTestId('asset-sheet')
		await sheet.getByRole('button', { name: /^Statut : / }).click()
		await page.getByRole('menuitem', { name: 'Disponible', exact: true }).click()
		await expect(sheet.getByRole('button', { name: 'Statut : Disponible, changer' })).toBeVisible()

		await sheet.getByRole('tab', { name: 'Historique' }).click()
		await expect(page).toHaveURL(/[?&]tab=history/)
		const events = sheet.getByTestId('history-event')
		await expect(events.filter({ hasText: 'Statut : Disponible' })).toBeVisible()
		await expect(events.filter({ hasText: 'Création du moyen' })).toBeVisible()
		await expect(events.filter({ hasText: 'E2E Test User à bord' })).toBeVisible()
		await expect(sheet.getByRole('list', { name: /^Statuts depuis / })).toBeVisible()

		// One filter at a time; an empty one says so.
		await sheet.getByRole('button', { name: 'Messages' }).click()
		await expect(sheet.getByText('Rien à afficher')).toBeVisible()
		await sheet.getByRole('button', { name: 'Tout' }).click()

		// Before the first position: the line is chosen, the map shows nothing.
		const created = events.filter({ hasText: 'Création du moyen' }).getByRole('button')
		await created.click()
		await expect(created).toHaveAttribute('aria-pressed', 'true')
		await expect(page.getByTestId('history-here')).toHaveCount(0)

		// The status: « Ici à … » where the Moyen was; choosing it again clears the mark.
		const status = events.filter({ hasText: 'Statut : Disponible' }).getByRole('button')
		await status.click()
		await expect(page.getByTestId('history-here')).toContainText(/^Ici à \d\d:\d\d$/)

		if (mode.language === 'en' || mode.theme === 'dark') {
			await page.evaluate(
				([theme, language]) => {
					window.localStorage.setItem('faufil-theme', theme)
					window.localStorage.setItem('faufil-language', language)
				},
				[mode.theme, mode.language] as const,
			)
			await page.reload()
			const tab = mode.language === 'en' ? 'History' : 'Historique'
			await expect(sheet.getByRole('tab', { name: tab, selected: true })).toBeVisible()
			await sheet.getByTestId('history-event').first().getByRole('button').first().click()
			await expect(page.getByTestId('history-here')).toBeVisible()
		}
		await page.waitForTimeout(1500)
		await page.screenshot({ path: test.info().outputPath(`${mode.file}.png`) })
		if (process.env.CAPTURE_DIR) {
			await page.screenshot({ path: `${process.env.CAPTURE_DIR}/${mode.file}.png` })
		}

		if (mode.language === 'fr' && mode.theme === 'light') {
			await status.click()
			await expect(page.getByTestId('history-here')).toHaveCount(0)
		}
	})
}
