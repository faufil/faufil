import { type Page, expect } from '@playwright/test'

import {
	assignCurrentUserToAsset,
	createAsset,
	createOrgAndEnter,
	loginAsNewUser,
	reportPosition,
} from './test-helpers'

// Setup shared by the Rejeu specs: an ACTIVE Operation with one Asset carrying the
// current user and a captured position, so the replay has a marker to show (or hide).
export async function setUpReplayOperation(
	page: Page,
): Promise<{ operationId: string; assetName: string }> {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await createOrgAndEnter(page, 'E2E Replay Org')

	const opName = `E2E Replay Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	// /operations/<id>/<tab> — the id is the 3rd segment.
	const operationId = new URL(page.url()).pathname.split('/')[2] as string

	// Activate (PREPARING → ACTIVE) so the Operation carries `activatedAt`, the
	// replay timeline's left bound: the scrubber only renders once it is set.
	const header = page.locator('header').filter({ has: page.getByRole('heading', { name: opName }) })
	await header.getByRole('button', { name: /changer le statut de l'Opération$/ }).click()
	await page.getByRole('menuitem', { name: "Ouvrir l'Opération" }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Ouvrir', exact: true }).click()
	await expect(header.getByText('Ouverte')).toBeVisible()

	const assetName = `E2E Replay Asset ${crypto.randomUUID()}`
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await createAsset(page, assetName)
	await assignCurrentUserToAsset(page, assetName)
	await reportPosition(page, operationId, { lat: 48.8566, lon: 2.3522, accuracy: 10 })
	// The timeline runs from activation to now: without a few seconds of past, the whole
	// bar is ~2 s wide (the slider steps by 1 s) and playback reaches the session's bound
	// at once, which rightly triggers delta loads.
	await page.waitForTimeout(6_000)

	return { operationId, assetName }
}

// The replay tab is hidden from the rail by default: open it by its URL.
export async function openReplay(page: Page, operationId: string) {
	await page.goto(`/operations/${operationId}/timeTravel`)
	const slider = page.getByRole('slider')
	// A cold load of the workspace: on a busy CI machine it takes more than 5 s.
	await expect(slider).toBeVisible({ timeout: 15_000 })
	const box = await slider.boundingBox()
	if (!box) throw new Error('the replay slider has no bounding box')
	return box
}

// Counts requests by tRPC procedure name. `httpBatchStreamLink` (apps/command/src/lib/
// trpc.ts) can fold several procedures fired in the same tick into one HTTP request whose
// URL lists all of them comma-separated, so a substring match still counts correctly.
// `track` counts full loads only, from the Operation's start: the session's first request
// is one, and a delta ([bound, now]) starts later. The session opens with the
// tab, so scrubbing past that bound legitimately fetches the few seconds since.
export function trackReplayRequests(page: Page) {
	const counts = { replay: 0, track: 0 }
	let operationStart: string | undefined
	page.on('request', (request) => {
		const url = request.url()
		if (url.includes('replay.')) counts.replay += 1
		if (!url.includes('replay.track')) return
		// In a batch, the input of each procedure sits under its position in the URL
		// (the first load folded with the workspace's queries read another one's input).
		const { pathname, searchParams } = new URL(url)
		const procedures = pathname.slice(pathname.lastIndexOf('/') + 1).split(',')
		const input = JSON.parse(searchParams.get('input') ?? '{}')
		const since: string | undefined = input[String(procedures.indexOf('replay.track'))]?.since
		operationStart ??= since
		if (since === operationStart) counts.track += 1
	})
	return counts
}
