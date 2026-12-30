import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { type Page, expect, test } from '@playwright/test'

import { psql } from './psql'
import { runPnpm, withinStep } from './step-limits'
import { createOperationAndGoToMembers, createOrgAndEnter, loginAsNewUser } from './test-helpers'

test.use({ locale: 'fr-FR' })
// The shared dev database holds many rows from past runs: the lists get a long first wait.
// CI starts empty and keeps the suite's limit: only that limit ends a frozen tab.
test.setTimeout(process.env.CI ? 120_000 : 300_000)
const SLOW_LIST = { timeout: 120_000 }

// Journal (Retours, Actions, Registre d'instance) and Serveur, Données. The captures
// are compared by hand with docs/design-refs/2281-administration-instance/renders/admin-09
// to admin-12, in light, dark and English. `signUpTestUser` makes every e2e user an
// Instance Manager. Santé has its own spec (instance-admin-server-metrics.spec.ts).
const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/2281-administration-instance/impl',
)

async function seed(page: Page, name: string) {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page, name)
	await expect(page).toHaveURL('/')
}

// A report from App Terrain, newest of the list, so Retours opens it first.
function insertReport(body: string) {
	psql(
		`INSERT INTO feedback (id, kind, body, app, platform, app_version, os_version, device_model, route, locale, submitter_user_id, submitter_label, operation_label)
		 VALUES (gen_random_uuid(), 'bug', '${body}', 'field', 'android', '1.60', '14', 'Pixel 7', 'Carte', 'fr', 'e2e', 'Lou Robert', 'Trail des Deux Rives')`,
	)
}

test('Administration d’instance : Retours, Actions, Registre et Données', async ({ page }) => {
	const suffix = crypto.randomUUID().slice(0, 8)
	const name = `Noa Petit ${suffix}`
	await seed(page, name)
	const body = `La carte reste vide ${suffix}.`
	insertReport(body)

	// Retours: a report opens on the right (the newest by default, and other runs insert theirs
	// in parallel, so this one is chosen); « Archiver » takes it out of « À trier ».
	await page.goto('/instance-admin/journal/feedback')
	const detail = page.getByTestId('feedback-detail')
	await expect(detail).toBeVisible(SLOW_LIST)
	await page.getByRole('button', { name: new RegExp(body) }).click()
	await expect(detail).toContainText(body)
	await expect(detail).toContainText('Pixel 7, Android 14')
	await expect(page.getByText('Promotion manuelle vers GitHub')).toHaveCount(0)
	await detail.getByRole('button', { name: 'Archiver' }).click()
	await expect(page.getByRole('button', { name: new RegExp(body) })).toHaveCount(0)
	await page.getByRole('button', { name: 'Archivés' }).click()
	await page.getByRole('button', { name: new RegExp(body) }).click()
	await expect(detail.getByRole('button', { name: 'Désarchiver' })).toBeVisible()

	// Actions: entering an Operation writes a session start, hidden until the box is unchecked.
	await page.goto('/')
	await createOrgAndEnter(page, 'Secours du Val')
	await createOperationAndGoToMembers(page, 'Trail')
	await page.goto('/instance-admin/journal/actions')
	await page.getByRole('searchbox', { name: 'Rechercher dans le Journal' }).fill(suffix)
	const hide = page.getByRole('checkbox', { name: 'Masquer les connexions' })
	await expect(hide).toBeChecked()
	await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
	const sessionStart = page.getByRole('row').filter({ hasText: `Connexion de ${name}` })
	await expect(sessionStart).toHaveCount(0, SLOW_LIST)
	await hide.uncheck()
	await expect(sessionStart.first()).toBeVisible(SLOW_LIST)

	// Registre d'instance: the shared table with its Acteur and Période filters.
	await page.goto('/instance-admin/journal/registry')
	await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
	await expect(page.getByLabel('Acteur')).toBeVisible()
	await expect(page.getByLabel('Période')).toBeVisible()

	// Données: the counts sit in the danger zone; « Purger… » opens the typed confirmation.
	// Never confirmed here: the shared dev database keeps its positions.
	await page.goto('/instance-admin/server/data')
	const zone = page.getByTestId('data-purge-zone')
	await expect(zone).toContainText('Relevés bruts de position')
	await expect(zone).toContainText('Reste')
	await zone.getByRole('button', { name: 'Purger…' }).click()
	const confirm = page.getByRole('alertdialog')
	await expect(confirm).toContainText('Tapez PURGER pour confirmer')
	await expect(confirm.getByRole('button', { name: 'Purger définitivement' })).toBeDisabled()
	await confirm.getByRole('button', { name: 'Annuler' }).click()
})

const MODES = [
	{ name: 'clair', theme: 'light', language: 'fr' },
	{ name: 'sombre', theme: 'dark', language: 'fr' },
	{ name: 'en', theme: 'light', language: 'en' },
] as const

for (const mode of MODES) {
	test(`Administration d’instance : captures et axe du Journal et du Serveur, ${mode.name}`, async ({
		page,
	}) => {
		const suffix = crypto.randomUUID().slice(0, 8)
		await seed(page, `Lou Robert ${suffix}`)
		insertReport(`La carte reste vide après reconnexion réseau ${suffix}.`)
		await runPnpm(['--filter', '@faufil/api', 'seed:e2e-server-metrics'])
		await page.evaluate(
			([theme, language]) => {
				window.localStorage.setItem('faufil-theme', theme)
				window.localStorage.setItem('faufil-language', language)
			},
			[mode.theme, mode.language] as const,
		)

		await page.goto('/instance-admin/journal/feedback')
		await page.getByRole('button', { name: new RegExp(`réseau ${suffix}`) }).click(SLOW_LIST)
		await expect(page.getByTestId('feedback-detail')).toContainText(suffix)
		await capture(page, `admin-09-adminretours-${mode.name}`)

		await page.goto('/instance-admin/journal/actions')
		await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
		await capture(page, `admin-10-adminactions-${mode.name}`)

		await page.goto('/instance-admin/server')
		await expect(page.getByTestId('server-metrics-navis-requests')).toBeVisible(SLOW_LIST)
		await capture(page, `admin-11-adminserveur-${mode.name}`)

		await page.goto('/instance-admin/server/data')
		// The counts read the whole position history: they can take a while.
		await expect(page.getByTestId('data-purge-count').first()).not.toHaveText('…', SLOW_LIST)
		await capture(page, `admin-12-admindonnees-${mode.name}`)
	})
}

async function capture(page: Page, name: string) {
	// Off the row just clicked: its hover tint is not what the capture compares.
	await page.mouse.move(0, 0)
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, `${name}.png`), animations: 'disabled' })
	// The Acteur select can list every Instance Manager of the shared database.
	const axe = new AxeBuilder({ page }).exclude('select')
	const results = await withinStep(`axe on ${name}`, axe.analyze())
	expect(
		results.violations.map(
			(violation) =>
				`${name} ${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
		),
	).toEqual([])
}
