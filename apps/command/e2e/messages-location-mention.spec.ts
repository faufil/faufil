import { type Page, expect, test } from '@playwright/test'

import { openOperation } from './open-operation'
import {
	assignCurrentUserToAsset,
	reportPosition,
	setUpOperationWithAssetAndPoi,
} from './test-helpers'

// (§18): a place joined to a Message and a mention of a Moyen, as the
// App Coordination shows them. Captures for the PR, compared with maquette 1186 (01 and 06),
// in light, dark and English. The composer does not join a place yet: the messages
// are sent through the API, as App Terrain would.

const API_URL = `http://localhost:${process.env.E2E_API_PORT ?? '3002'}`
const GONE_POI_ID = '99999999-9999-4999-8999-999999999999'

async function trpcQuery<T>(page: Page, path: string, input: unknown): Promise<T> {
	return page.evaluate(
		async ([url, route, value]) => {
			const query = encodeURIComponent(JSON.stringify(value))
			const response = await fetch(`${url}/trpc/${route}?input=${query}`, {
				credentials: 'include',
			})
			return (await response.json()).result.data
		},
		[API_URL, path, input] as const,
	) as Promise<T>
}

async function send(page: Page, input: Record<string, unknown>): Promise<void> {
	const status = await page.evaluate(
		async ([url, body]) => {
			const response = await fetch(`${url}/trpc/message.send`, {
				method: 'POST',
				credentials: 'include',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body),
			})
			return response.status
		},
		[API_URL, input] as const,
	)
	expect(status).toBe(200)
}

type Row = { id: string; name: string; lat: number | null; lon: number | null }

async function seedMessages(page: Page, operationId: string, assetName: string, poiName: string) {
	const assets = await trpcQuery<Row[]>(page, 'asset.list', { operationId })
	const pois = await trpcQuery<Row[]>(page, 'poi.list', { operationId })
	const asset = assets.find((row) => row.name === assetName) as Row
	const poi = pois.find((row) => row.name === poiName) as Row
	const base = { operationId, targetType: 'operation' as const }
	const poiLocation = { kind: 'poi', id: poi.id, name: poi.name, icon: 'Droplets' }
	const at = new Date().toISOString()

	await send(page, { ...base, location: { ...poiLocation, lat: poi.lat, lon: poi.lon } })
	await send(page, {
		...base,
		text: 'Faites le plein ici.',
		location: { ...poiLocation, lat: poi.lat, lon: poi.lon },
	})
	const mention = `@${assetName}`
	await send(page, {
		...base,
		text: `${mention}, vous êtes où ?`,
		mentions: [{ assetId: asset.id, start: 0, length: mention.length }],
	})
	await send(page, {
		...base,
		location: {
			kind: 'asset',
			id: asset.id,
			name: asset.name,
			lat: 48.8566,
			lon: 2.3522,
			positionAt: at,
		},
	})
	await send(page, {
		...base,
		text: 'Rendez-vous ici',
		location: { kind: 'point', lat: 48.8612, lon: 2.3405 },
	})
	// 06, cas particuliers: a POI moved since the writing, and one deleted.
	await send(page, {
		...base,
		location: { ...poiLocation, lat: (poi.lat as number) + 0.01, lon: poi.lon },
	})
	await send(page, {
		...base,
		location: {
			kind: 'poi',
			id: GONE_POI_ID,
			name: 'Poste de secours Nord',
			lat: 48.87,
			lon: 2.35,
		},
	})
}

const MODES = [
	{ name: 'clair', theme: 'light', language: 'fr', file: '2791-messages-lieu' },
	{ name: 'sombre', theme: 'dark', language: 'fr', file: '2791-messages-lieu-sombre' },
	{ name: 'en', theme: 'light', language: 'en', file: '2791-messages-lieu-en' },
] as const

for (const mode of MODES) {
	test(`a place and a mention in the Messages, ${mode.name}`, async ({ page }) => {
		test.setTimeout(150_000)
		await page.setViewportSize({ width: 1440, height: 900 })
		const { assetName, poiName } = await setUpOperationWithAssetAndPoi(page)
		const operationId = page.url().match(/operations\/([0-9a-f-]{36})/)?.[1] as string
		expect(operationId).toBeTruthy()
		await assignCurrentUserToAsset(page, assetName)
		openOperation(operationId)
		await reportPosition(page, operationId, { lat: 48.8566, lon: 2.3522, accuracy: 8 })
		await seedMessages(page, operationId, assetName, poiName)

		await page.evaluate(
			([theme, language]) => {
				window.localStorage.setItem('faufil-theme', theme)
				window.localStorage.setItem('faufil-language', language)
			},
			[mode.theme, mode.language] as const,
		)
		await page.reload()
		await page.getByRole('button', { name: 'Messages' }).click()
		// The point's card: the map centres on it and sets the orange marker.
		const point = page.locator('[data-message-location]').filter({ hasText: '48.86120' })
		await expect(point).toBeVisible()
		await point.click()

		await page.waitForTimeout(1500)
		await page.screenshot({ path: test.info().outputPath(`${mode.file}.png`) })
		if (process.env.CAPTURE_DIR) {
			await page.screenshot({ path: `${process.env.CAPTURE_DIR}/${mode.file}.png` })
		}
	})
}
