import { type Page, expect, test } from '@playwright/test'

import { openOperation } from './open-operation'
import {
	assignCurrentUserToAsset,
	reportPosition,
	setUpOperationWithAssetAndPoi,
} from './test-helpers'

// « Joindre un lieu » in the App Coordination composer: a POI from the list, pasted coordinates,
// a point chosen on the map. Captures in light, dark and English, to compare with the mockup.

const MODES = [
	{ name: 'clair', theme: 'light', language: 'fr', suffix: '' },
	{ name: 'sombre', theme: 'dark', language: 'fr', suffix: '-sombre' },
	{ name: 'en', theme: 'light', language: 'en', suffix: '-en' },
] as const

const LABELS = {
	fr: { attach: 'Joindre un lieu', pick: 'Choisir sur la carte', clickMap: 'Cliquez sur la carte' },
	en: { attach: 'Attach a place', pick: 'Pick on the map', clickMap: 'Click on the map' },
}

async function capture(page: Page, file: string) {
	await page.waitForTimeout(800)
	await page.screenshot({ path: test.info().outputPath(`${file}.png`) })
	if (process.env.CAPTURE_DIR) {
		await page.screenshot({ path: `${process.env.CAPTURE_DIR}/${file}.png` })
	}
}

for (const mode of MODES) {
	test(`joins a POI, coordinates and a point on the map, ${mode.name}`, async ({ page }) => {
		test.setTimeout(180_000)
		const labels = LABELS[mode.language]
		await page.setViewportSize({ width: 1440, height: 900 })
		const { assetName, poiName } = await setUpOperationWithAssetAndPoi(page)
		const operationId = page.url().match(/operations\/([0-9a-f-]{36})/)?.[1] as string
		await assignCurrentUserToAsset(page, assetName)
		openOperation(operationId)
		await reportPosition(page, operationId, { lat: 48.8566, lon: 2.3522, accuracy: 8 })
		await page.evaluate(
			([theme, language]) => {
				window.localStorage.setItem('faufil-theme', theme)
				window.localStorage.setItem('faufil-language', language)
			},
			[mode.theme, mode.language] as const,
		)
		await page.reload()
		await page.getByRole('link', { name: 'Messages', exact: true }).click()
		await page
			.getByRole('button', { name: new RegExp(assetName) })
			.first()
			.click()

		// 02: the list, POIs then Moyens, from the open fil's Moyen.
		const attach = page.getByRole('button', { name: labels.attach })
		await attach.click()
		const search = page.getByPlaceholder(/^(Nom ou coordonnées|Name or coordinates)$/)
		await expect(page.getByRole('option', { name: new RegExp(poiName) })).toBeVisible()
		await capture(page, `place-joindre${mode.suffix}`)

		// 04: pasted coordinates, read as UTM.
		await search.fill('31U 452304 5411798')
		await expect(page.getByRole('option')).toContainText('48.85')
		await capture(page, `place-coordonnees${mode.suffix}`)
		if (mode.name !== 'clair') return

		// A POI joined from the keyboard, then sent with a text.
		await search.fill(poiName.slice(0, 6))
		await search.press('ArrowDown')
		await search.press('ArrowUp')
		await search.press('Enter')
		const field = page.getByPlaceholder(/Message à/)
		await expect(field).toBeFocused()
		await field.fill('Faites le plein ici.')
		await field.press('Enter')
		const card = page.locator('[data-message-location]').filter({ hasText: poiName })
		await expect(card).toBeVisible()

		// 03: a point chosen on the map; Échap first gives up without losing the text.
		await field.fill('Rendez-vous ici')
		await attach.click()
		await page.getByRole('button', { name: labels.pick }).click()
		await expect(page.getByText(labels.clickMap)).toBeVisible()
		await capture(page, 'place-choisir-sur-la-carte')
		await page.keyboard.press('Escape')
		await expect(page.getByText(labels.clickMap)).toBeHidden()
		await expect(field).toHaveValue('Rendez-vous ici')

		await attach.click()
		await page.getByRole('button', { name: labels.pick }).click()
		const canvas = page.locator('.maplibregl-canvas')
		const box = await canvas.boundingBox()
		if (!box) throw new Error('no map')
		await canvas.click({ position: { x: box.width * 0.3, y: box.height * 0.75 } })
		await expect(page.getByText('Point sur la carte').first()).toBeVisible()
		await capture(page, 'place-point-pret')
		await field.fill('')
		await page.getByRole('button', { name: 'Envoyer', exact: true }).click()
		await expect(
			page.locator('[data-message-location]').filter({ hasText: 'Point sur la carte' }),
		).toBeVisible()
	})
}

test('on a phone, « Choisir sur la carte » goes to Pilotage and back to the fil', async ({
	page,
}) => {
	test.setTimeout(180_000)
	await page.setViewportSize({ width: 1440, height: 900 })
	const { assetName } = await setUpOperationWithAssetAndPoi(page)
	const operationId = page.url().match(/operations\/([0-9a-f-]{36})/)?.[1] as string
	await page.setViewportSize({ width: 390, height: 844 })
	await page.goto(`/operations/${operationId}/messages`)
	await page
		.getByRole('button', { name: new RegExp(assetName) })
		.first()
		.click()
	const field = page.getByPlaceholder(/Message à/)
	await field.fill('Rendez-vous ici')
	await page.getByRole('button', { name: 'Joindre un lieu' }).click()
	await page.getByRole('button', { name: 'Choisir sur la carte' }).click()

	await expect(page).toHaveURL(/\/equipes/)
	await expect(page.getByText('Cliquez sur la carte')).toBeVisible()
	await capture(page, 'place-telephone-choisir')
	const canvas = page.locator('.maplibregl-canvas')
	const box = await canvas.boundingBox()
	if (!box) throw new Error('no map')
	await canvas.click({ position: { x: box.width * 0.5, y: box.height * 0.3 } })

	await expect(page).toHaveURL(/\/messages\?fil=/)
	await expect(page.getByText('Point sur la carte')).toBeVisible()
	await expect(field).toHaveValue('Rendez-vous ici')
	await capture(page, 'place-telephone-point-pret')
})
