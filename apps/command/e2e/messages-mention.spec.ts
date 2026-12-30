import { type Page, expect, test } from '@playwright/test'

import { psql } from './psql'
import { setUpOperationWithAssetAndPoi } from './test-helpers'

// `@` in the App Coordination composer: the list of Moyens with their Équipe, the chosen name
// as a pill, then sent. Captures in light, dark and English, to compare with the mockup.

const MODES = [
	{ name: 'clair', theme: 'light', language: 'fr', suffix: '' },
	{ name: 'sombre', theme: 'dark', language: 'fr', suffix: '-sombre' },
	{ name: 'en', theme: 'light', language: 'en', suffix: '-en' },
] as const

async function capture(page: Page, file: string) {
	await page.waitForTimeout(500)
	await page.screenshot({ path: test.info().outputPath(`${file}.png`) })
	if (process.env.CAPTURE_DIR) {
		await page.screenshot({ path: `${process.env.CAPTURE_DIR}/${file}.png` })
	}
}

// A copy of a row under another id and name, so the list reads like the mockup.
function copyRow(table: 'assets' | 'teams', id: string, changes: Record<string, string>): string {
	const json = JSON.stringify(changes).replaceAll("'", "''")
	return psql(`insert into ${table}
		select (jsonb_populate_record(null::${table},
			to_jsonb(t) || jsonb_build_object('id', gen_random_uuid()) || '${json}'::jsonb)).*
		from ${table} t where id = '${id}' returning id`).split('\n')[0] // Then « INSERT 0 1 »
}

function nameTheMockupMoyens(assetName: string) {
	const assetId = psql(`select id from assets where name = '${assetName}'`)
	const teamId = psql(
		`select t.id from teams t join assets a on a.operation_id = t.operation_id where a.id = '${assetId}' and t.name like 'E2E Poi Team %'`,
	)
	psql(`update teams set name = 'Guets' where id = '${teamId}'`)
	psql(`update assets set name = 'Binôme Laval', team_id = '${teamId}' where id = '${assetId}'`)
	const patrols = copyRow('teams', teamId, { name: 'Patrouilles' })
	const vehicles = copyRow('teams', teamId, { name: 'Véhicules' })
	copyRow('assets', assetId, { name: 'Drone de veille' })
	copyRow('assets', assetId, { name: 'Patrouille Valcroissant', team_id: patrols })
	copyRow('assets', assetId, { name: 'VTT de liaison', team_id: vehicles })
}

// Sharp enough to crop the docs picture from.
test.use({ deviceScaleFactor: 2 })

// The docs picture: the list and the field, nothing of the e2e names around them.
async function captureForDocs(page: Page, language: string) {
	const list = await page.getByRole('listbox').boundingBox()
	const card = await page.locator('.rounded-xl.border.bg-card').last().boundingBox()
	if (!list || !card || !process.env.CAPTURE_DIR) return
	const x = card.x - 8
	const y = list.y - 8
	const clip = { x, y, width: card.width + 16, height: card.y + card.height + 8 - y }
	await page.screenshot({ path: `${process.env.CAPTURE_DIR}/doc-mention-${language}.png`, clip })
}

for (const mode of MODES) {
	test(`mentions a Moyen with @, ${mode.name}`, async ({ page }) => {
		test.setTimeout(180_000)
		await page.setViewportSize({ width: 1440, height: 900 })
		const { assetName } = await setUpOperationWithAssetAndPoi(page)
		nameTheMockupMoyens(assetName)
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
			.getByRole('button', { name: /Binôme Laval/ })
			.first()
			.click()

		// 05, left: `@v` lists the Moyens with a word starting with v, with their Équipe.
		const field = page.getByPlaceholder(/Message à|Message to/)
		await field.pressSequentially(mode.language === 'en' ? 'Join @v' : 'Rejoignez @v')
		const list = page.getByRole('listbox')
		await expect(list.getByRole('option')).toHaveText([
			/Drone de veille\s*Guets/,
			/Patrouille Valcroissant\s*Patrouilles/,
			/VTT de liaison\s*Véhicules/,
		])
		await capture(page, `mention-liste${mode.suffix}`)
		if (mode.theme === 'light') await captureForDocs(page, mode.language)

		// 05, right: the chosen name as a pill in the field.
		await field.press('Enter')
		await expect(list).toBeHidden()
		await expect(field).toHaveValue(/@Drone de veille $/)
		await capture(page, `mention-choisie${mode.suffix}`)
		if (mode.name !== 'clair') return

		// Sent with its mention. This copy has no position, so its name stays plain bold.
		await field.pressSequentially('au parking')
		await field.press('Enter')
		await expect(page.getByText('@Drone de veille', { exact: true })).toBeVisible()
		await capture(page, 'mention-envoyee')

		// Échap closes the list and keeps the text; Retour arrière removes a whole name.
		await field.pressSequentially('@pat')
		await expect(list).toBeVisible()
		await field.press('Escape')
		await expect(list).toBeHidden()
		await expect(field).toHaveValue('@pat')
		await field.fill('')
		await field.pressSequentially('@vtt')
		await field.press('Enter')
		await field.press('Backspace')
		await field.press('Backspace')
		await expect(field).toHaveValue('')
	})
}
