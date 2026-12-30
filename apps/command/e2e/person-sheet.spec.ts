import { type Page, expect, test } from '@playwright/test'

import { openOperation } from './open-operation'
import { assignCurrentUserToAsset, setUpOperationWithAssetAndPoi } from './test-helpers'

// The sheet of a person opens from the crew of a Moyen, in the list
// (« … ») and in the Moyen's sheet, has its own address, and goes back to the Moyen's sheet.

const PERSON = 'E2E Test User'

// Three readings, oldest first, the battery going down from 98 % to 77 %.
async function reportBatteryReadings(page: Page, operationId: string): Promise<void> {
	const apiUrl = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`
	const statuses = await page.evaluate(
		async ([url, opId]) => {
			const now = Date.now()
			const readings = [
				{ minutesAgo: 20, batteryLevel: 98 },
				{ minutesAgo: 10, batteryLevel: 88 },
				{ minutesAgo: 1, batteryLevel: 77 },
			]
			const results: number[] = []
			for (const { minutesAgo, batteryLevel } of readings) {
				const response = await fetch(`${url}/trpc/position.report`, {
					method: 'POST',
					credentials: 'include',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						operationId: opId,
						lat: 48.8566,
						lon: 2.3522,
						accuracy: 8,
						batteryLevel,
						capturedAt: new Date(now - minutesAgo * 60_000).toISOString(),
					}),
				})
				results.push(response.status)
			}
			return results
		},
		[apiUrl, operationId] as const,
	)
	expect(statuses).toEqual([200, 200, 200])
}

for (const theme of ['light', 'dark'] as const) {
	test(`the sheet of a person opens from a Moyen's crew, theme ${theme}`, async ({ page }) => {
		test.setTimeout(120_000)
		await page.setViewportSize({ width: 1440, height: 900 })
		await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [
			'faufil-theme',
			theme,
		] as const)
		const { assetName } = await setUpOperationWithAssetAndPoi(page)
		const operationId = page.url().match(/operations\/([0-9a-f-]{36})/)?.[1]
		expect(operationId).toBeTruthy()
		await assignCurrentUserToAsset(page, assetName)
		openOperation(operationId as string)
		await reportBatteryReadings(page, operationId as string)

		const row = page.getByTestId('asset-row').filter({ hasText: assetName })
		const assetSheet = page.getByTestId('asset-sheet')
		const personSheet = page.getByTestId('person-sheet')

		// From the list: the crew member's « … », « Voir la fiche ».
		await row.hover()
		await row.getByRole('button', { name: `Actions de l’équipier ${PERSON}` }).click()
		await page.getByRole('menuitem', { name: 'Voir la fiche' }).click()
		await expect(personSheet.getByRole('heading', { name: PERSON })).toBeFocused()
		await expect(page).toHaveURL(/[?&]person=[^&]+/)

		await expect(personSheet.getByText(/^Admin, e2e-/)).toBeVisible()
		await expect(personSheet.getByRole('region', { name: 'Téléphone' })).toBeVisible()
		await expect(personSheet.getByText('77 %')).toBeVisible()
		await expect(
			personSheet.getByRole('img', { name: /^Batterie de 98 % à 77 % entre .+ et .+$/ }),
		).toBeVisible()
		await expect(personSheet.getByRole('button', { name: new RegExp(assetName) })).toHaveCount(2)
		await expect(personSheet.getByRole('button', { name: 'Changer de moyen' })).toBeVisible()
		await page.screenshot({ path: test.info().outputPath(`person-sheet-${theme}.png`) })

		// « ← <Moyen> » goes back to the Moyen's sheet.
		await personSheet.getByRole('button', { name: assetName }).first().click()
		await expect(personSheet).toBeHidden()
		await expect(assetSheet.getByRole('heading', { name: assetName })).toBeVisible()
		await expect(page).not.toHaveURL(/[?&]person=/)

		// From the Moyen's sheet: a click on the crew member.
		await assetSheet.getByRole('button', { name: `Ouvrir la fiche de ${PERSON}` }).click()
		await expect(personSheet.getByRole('heading', { name: PERSON })).toBeVisible()

		// The address opens the same sheet.
		const address = page.url()
		await page.reload()
		expect(page.url()).toBe(address)
		await expect(personSheet.getByRole('heading', { name: PERSON })).toBeVisible()
	})
}
