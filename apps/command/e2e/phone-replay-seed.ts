// The invented Suivis of the replay specs, written straight into `positions`
// (capture and reception times are the point of the screen, and the API stamps reception
// itself), plus a Sortie en solo with its Check-ins.
import { type Page, expect } from '@playwright/test'

import { createOrganizationInDialog } from './organization-helpers'
import { parisMidnight } from './paris-time'
import { insertMeasures } from './phone-replay-measures-seed'
import { psql } from './psql'
import { assignCurrentUserToAsset, createAsset, loginAsNewUser } from './test-helpers'

export const MINUTE = 60_000
export const DAY = 24 * 60 * MINUTE

export type Row = {
	at: number
	received: number
	lat: number
	lon: number
	accuracy: number
	battery: number
}

type At = (hhmm: string) => number

// When the API got a point captured at `time`: live, or held back with others.
function receivedAt(time: number, i: number, at: At): number {
	if (time >= at('09:33') && time < at('09:47')) return at('09:47')
	if (time >= at('10:30') && time < at('10:43')) return time + (18 + ((i * 13) % 55)) * 1000
	if (time >= at('10:43') && time < at('11:20')) return at('11:20') + 4000
	if (time >= at('11:28') && time < at('11:43')) return at('11:43')
	if (time >= at('11:43') && time < at('11:58')) return at('11:58')
	return time + 1000 + ((i * 7) % 20) * 100
}

// The day's Suivi: 08:32 to 12:42, a point every 15 s, with two bursts, a slow stretch, a gap
// and a batch every 15 minutes at the end, as in the mockup.
function mainSession(day: number): Row[] {
	const at: At = (hhmm) => {
		const [h, m] = hhmm.split(':').map(Number) as [number, number]
		return day + (h * 60 + m) * MINUTE
	}
	const start = at('08:32')
	const end = at('12:42')
	const rows: Row[] = []
	for (let time = start, i = 0; time <= end; time += 15_000, i++) {
		if (time > at('10:53') && time < at('11:02')) continue
		const progress = (time - start) / (end - start)
		const angle = progress * 2 * Math.PI
		const poor = time >= at('10:43') && time < at('11:20')
		rows.push({
			at: time,
			received: receivedAt(time, i, at),
			lat: 44.86 + 0.03 * Math.sin(angle) + 0.004 * Math.sin(angle * 9),
			lon: 5.83 + 0.05 * Math.cos(angle) + 0.004 * Math.cos(angle * 7),
			accuracy: poor ? 25 + (i % 20) : 5 + (i % 7),
			battery: Math.round(92 - 26 * progress),
		})
	}
	return rows
}

// Older Suivis, simpler: live points every 30 s, and one late stretch each.
function olderSession(startAt: number, minutes: number, lateFrom: number, lateTo: number): Row[] {
	const rows: Row[] = []
	for (let m = 0; m <= minutes; m += 0.5) {
		const time = startAt + m * MINUTE
		const late = m >= lateFrom && m < lateTo
		rows.push({
			at: time,
			received: late ? startAt + lateTo * MINUTE : time + 2000,
			lat: 44.86 + 0.01 * Math.sin(m / 20),
			lon: 5.83 + 0.01 * Math.cos(m / 20),
			accuracy: 6,
			battery: Math.round(95 - (m / 60) * 4),
		})
	}
	return rows
}

export function insert(rows: Row[], ids: { operationId: string; assetId: string; userId: string }) {
	for (let i = 0; i < rows.length; i += 400) {
		const values = rows
			.slice(i, i + 400)
			.map(
				(row) =>
					`(gen_random_uuid(), '${ids.operationId}', '${ids.userId}', '${ids.assetId}', ${row.lat}, ${row.lon}, ${row.accuracy}, ${row.battery}, '${new Date(row.at).toISOString()}', '${new Date(row.received).toISOString()}')`,
			)
			.join(',')
		psql(
			`INSERT INTO positions (id, operation_id, user_id, asset_id, lat, lon, accuracy, battery_level, captured_at, received_at) VALUES ${values}`,
		)
	}
}

// A Sortie en solo over the day's Suivi: an hourly Check-in, the first 7 min late.
function soloOuting(day: number, ids: { operationId: string; assetId: string; userId: string }) {
	const at = (hhmm: string) => {
		const [h, m] = hhmm.split(':').map(Number) as [number, number]
		return `'${new Date(day + (h * 60 + m) * MINUTE).toISOString()}'`
	}
	const id = crypto.randomUUID()
	psql(
		`INSERT INTO solo_outings (id, operation_id, asset_id, user_id, started_at, planned_end_at, check_in_interval_minutes, grace_minutes, signal_lost_minutes, next_check_in_due_at, ended_at) VALUES ('${id}', '${ids.operationId}', '${ids.assetId}', '${ids.userId}', ${at('08:45')}, ${at('12:45')}, 60, 5, 30, ${at('13:38')}, ${at('12:42')})`,
	)
	const checkIns = ['09:52', '10:50', '11:48', '12:38']
		.map((time, i) => `('${id}', 'c${i}', ${at(time)}, ${at(time)})`)
		.join(',')
	psql(
		`INSERT INTO solo_outing_check_ins (solo_outing_id, client_id, captured_at, received_at) VALUES ${checkIns}`,
	)
}

export async function seed(page: Page) {
	const { email } = await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	const suffix = crypto.randomUUID().slice(0, 8)
	const orgName = `Replay Org ${suffix}`
	await createOrganizationInDialog(page, orgName)
	await page
		.locator('[data-slot="card"]')
		.filter({ hasText: orgName })
		.getByRole('link', { name: orgName })
		.click()
	const opName = `Replay Op ${suffix}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	const operationId = new URL(page.url()).pathname.split('/')[2] as string
	const assetName = `Replay Moyen ${suffix}`
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	await page
		.getByRole('navigation', { name: 'Paramètres' })
		.getByRole('link', { name: 'Moyens et équipes' })
		.click()
	await createAsset(page, assetName)
	await assignCurrentUserToAsset(page, assetName)

	const userId = psql(`SELECT id FROM users WHERE email = '${email}'`)
	const assetId = psql(
		`SELECT id FROM assets WHERE operation_id = '${operationId}' AND name = '${assetName}'`,
	)
	psql(`UPDATE users SET name = 'Lou R.' WHERE id = '${userId}'`)
	// The person's name comes from the live list, which only holds active Opérations.
	psql(`UPDATE operations SET status = 'ACTIVE' WHERE id = '${operationId}'`)
	const midnight = parisMidnight()
	const day = (back: number) => midnight - back * DAY
	const ids = { operationId, assetId, userId }
	insert(mainSession(day(1)), ids)
	soloOuting(day(1), ids)
	insertMeasures(day(1), ids)
	insert(olderSession(day(3) + (14 * 60 + 5) * MINUTE, 77, 40, 41), ids)
	insert(olderSession(day(4) + (16 * 60 + 41) * MINUTE, 72, 64, 72), ids)
	insert(olderSession(day(7) + (9 * 60 + 10) * MINUTE, 182, 60, 152), ids)
	insert(olderSession(day(15) + (10 * 60 + 20) * MINUTE, 145, 100, 107), ids)
	return {
		...ids,
		listUrl: `/instance-admin/field-supervision/${operationId}/${assetId}?userId=${userId}`,
	}
}
