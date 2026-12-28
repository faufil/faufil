// A link received by SMS, opened in the App Coordination: the page shows
// the record, records nothing before « Confirmer », then opens the Alerte. A record is signed
// with the key the API derives from its secret, as the App Terrain does.
//
// SMS_CAPTURES=<dir> also saves screens 07, 08 and 09 of docs/design-refs/2322-sms, in light,
// dark and English, at a phone's width.
import { mkdirSync } from 'node:fs'
import path from 'node:path'

import { buildSmsRecordsLink, deriveSmsRecordKey, encodeSmsRecord } from '@faufil/domain'
import { type Page, expect, test } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { psql } from './psql'
import { assignCurrentUserToAsset, createAsset, loginAsNewUser } from './test-helpers'

// apps/api/src/sms-record-key.ts falls back to this secret without BETTER_AUTH_SECRET.
const SECRET = process.env.BETTER_AUTH_SECRET ?? 'navis-development-sms-record-key'
const CAPTURES = process.env.SMS_CAPTURES
const ASSET = 'Patrouille Valcroissant'
const POSITION = { lat: 44.73912, lon: 5.4221, accuracyMeters: 8 }
const minutesAgo = (minutes: number) =>
	new Date(Math.floor(Date.now() / 60_000) * 60_000 - minutes * 60_000)

async function setUp(page: Page) {
	const { email } = await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	const suffix = crypto.randomUUID().slice(0, 8)
	const orgName = `SMS Org ${suffix}`
	await createOrganizationInDialog(page, orgName)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	const opName = `SMS Op ${suffix}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	const operationId = new URL(page.url()).pathname.split('/')[2] as string
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	await page
		.getByRole('navigation', { name: 'Paramètres' })
		.getByRole('link', { name: 'Moyens et équipes' })
		.click()
	await createAsset(page, ASSET)
	await assignCurrentUserToAsset(page, ASSET)

	const userId = psql(`SELECT id FROM users WHERE email = '${email}'`)
	const assetId = psql(
		`SELECT id FROM assets WHERE operation_id = '${operationId}' AND name = '${ASSET}'`,
	)
	psql(`UPDATE operations SET status = 'ACTIVE' WHERE id = '${operationId}'`)
	// The records are dated back: the person was already on the Moyen then.
	psql(
		`UPDATE assignments SET started_at = now() - interval '1 hour' WHERE operation_id = '${operationId}'`,
	)
	const key = deriveSmsRecordKey(SECRET, operationId, userId)
	const linkHash = (record: Parameters<typeof encodeSmsRecord>[0]) => {
		const link = buildSmsRecordsLink(operationId, [encodeSmsRecord(record, operationId, key)])
		return link.slice(link.indexOf('#') + 1)
	}
	return { operationId, userId, assetId, linkHash }
}

async function capture(page: Page, name: string) {
	if (!CAPTURES) return
	mkdirSync(CAPTURES, { recursive: true })
	// The map tiles come from a third party: give them a moment, as the other captures do.
	await page.waitForTimeout(1500)
	await page.screenshot({ path: path.join(CAPTURES, `${name}.png`) })
}

async function captureVariants(page: Page, name: string) {
	if (!CAPTURES) return
	await capture(page, name)
	for (const [suffix, key, value] of [
		['sombre', 'faufil-theme', 'dark'],
		['en', 'faufil-language', 'en'],
	] as const) {
		await page.evaluate(([k, v]) => window.localStorage.setItem(k, v), [key, value] as const)
		await page.reload()
		await expect(page.locator('article').first()).toBeVisible()
		await capture(page, `${name}-${suffix}`)
		await page.evaluate((k) => window.localStorage.removeItem(k), key)
	}
	await page.reload()
	await expect(page.locator('article').first()).toBeVisible()
}

test('a SOS received by SMS opens its Alerte only on « Confirmer »', async ({ page }) => {
	const { operationId, userId, assetId, linkHash } = await setUp(page)
	const sos = linkHash({
		userId,
		assetId,
		at: minutesAgo(4),
		position: POSITION,
		sosAttemptId: crypto.randomUUID(),
	})

	// Set up at a computer's width, read the SMS at a phone's.
	await page.setViewportSize({ width: 390, height: 844 })
	await page.goto(`/sms#${sos}`)
	const confirm = page.getByRole('button', { name: "Ouvrir l'Alerte et placer le Moyen" })
	await expect(page.getByRole('heading', { name: 'SOS reçu par SMS' })).toBeVisible()
	await expect(page.getByText(ASSET)).toBeVisible()
	await expect(page.getByText('44.73912, 5.42210 · à 8 m près')).toBeVisible()
	await expect(confirm).toBeVisible()
	await captureVariants(page, '07-confirmer')
	expect(psql(`SELECT count(*) FROM alerts WHERE operation_id = '${operationId}'`)).toBe('0')

	await confirm.click()
	await expect(page.getByRole('heading', { name: 'Alerte ouverte' })).toBeVisible()
	await expect(page.getByText('Responsables prévenus')).toBeVisible()
	await capture(page, '08-fait')
	expect(psql(`SELECT count(*) FROM alerts WHERE operation_id = '${operationId}'`)).toBe('1')

	// The Moyen is now at the SOS position, from 4 minutes ago: an older one stays in the Journal.
	const older = linkHash({ userId, assetId, at: minutesAgo(16), position: POSITION })
	await page.goto(`/sms#${older}`)
	await expect(page.getByText(/La carte a déjà une position plus récente/)).toBeVisible()
	await expect(page.getByRole('button', { name: 'Garder dans le Journal' })).toBeVisible()
	await captureVariants(page, '09-ancienne')
})

test('a damaged link says so', async ({ page }) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await page.goto('/sms#AQIDBAUGBwgJ')
	await expect(page.getByRole('alert')).toHaveText(/Lien abîmé/)
})
