import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { type Page, expect, test } from '@playwright/test'

import { loginAsNewUser, signUpTestUser } from './test-helpers'

test.use({ locale: 'fr-FR' })
// The shared dev database holds many users from past runs: the lists get a long first wait.
test.setTimeout(300_000)
const SLOW_LIST = { timeout: 120_000 }

// Utilisateurs (Gestionnaires d'instance as a view), a user's fiche and Terrain in
// the shared table. The captures are compared by hand with
// docs/design-refs/2281-administration-instance/renders/admin-06 to admin-08, in light,
// dark and English.
//
// `signUpTestUser` provisions every e2e user as an Instance Manager, so the spec removes
// the role from a second user, then names them again.
const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/2281-administration-instance/impl',
)

async function seed(page: Page, name: string) {
	await signUpTestUser(name)
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
}

test('Administration d’instance : Utilisateurs, fiche, Terrain', async ({ page }) => {
	const suffix = crypto.randomUUID().slice(0, 8)
	const name = `Camille Martin ${suffix}`
	await seed(page, name)

	// Utilisateurs: the search narrows to one row; the views are chips with their count.
	await page.goto('/instance-admin/users')
	await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
	await page.getByRole('searchbox', { name: 'Nom ou e-mail' }).fill(suffix)
	await expect(page.getByRole('row')).toHaveCount(2, SLOW_LIST)
	const row = page.getByRole('row').filter({ hasText: name })
	await expect(row).toContainText("Gestionnaire d'instance")
	await expect(page.getByRole('button', { name: /^Tous 1$/ })).toHaveAttribute(
		'aria-pressed',
		'true',
	)
	await page.getByRole('button', { name: /^Agents 0$/ }).click()
	await expect(page).toHaveURL('/instance-admin/users?view=agents')
	await expect(page.getByText('Aucun utilisateur ne correspond.')).toBeVisible(SLOW_LIST)
	await page.getByRole('button', { name: /^Gestionnaires d'instance 1$/ }).click()
	await expect(page).toHaveURL('/instance-admin/users?view=managers')
	await expect(row).toBeVisible(SLOW_LIST)

	// ⋯ removes the role after a confirmation; the view no longer lists them.
	await page.getByRole('button', { name: `Actions pour ${name}` }).click()
	await page.getByRole('menuitem', { name: "Retirer Gestionnaire d'instance" }).click()
	const revoke = page.getByRole('alertdialog')
	await expect(revoke).toContainText(`Retirer ${name} des Gestionnaires d'instance ?`)
	await revoke.getByRole('button', { name: 'Retirer' }).click()
	await expect(revoke).toBeHidden()
	await expect(page.getByText('Aucun utilisateur ne correspond.')).toBeVisible(SLOW_LIST)

	// The fiche names them again from its header button.
	await page.getByRole('button', { name: /^Tous/ }).click()
	await expect(row).not.toContainText("Gestionnaire d'instance", SLOW_LIST)
	await page.getByRole('button', { name: `Actions pour ${name}` }).click()
	await page.getByRole('menuitem', { name: 'Ouvrir la fiche' }).click()
	await expect(page).toHaveURL(/\/instance-admin\/users\/[^/?]+$/)
	await expect(page.getByRole('heading', { name })).toBeVisible()
	await expect(page.getByText("Ouvrir cette fiche est écrit au Registre d'instance.")).toBeVisible()
	await expect(page.getByText('Aucune Opération')).toBeVisible()
	await page.getByRole('button', { name: "Nommer Gestionnaire d'instance" }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Nommer' }).click()
	await expect(page.getByRole('button', { name: "Retirer Gestionnaire d'instance" })).toBeVisible()
	await expect(page.locator('header').filter({ hasText: name })).toContainText(
		"Gestionnaire d'instance",
	)

	// The managers page is gone: its old address opens the view.
	await page.goto('/instance-admin/users/managers')
	await expect(page).toHaveURL('/instance-admin/users?view=managers')

	// Terrain: the four usage tiles, then the Trackers with their state chips.
	await page.goto('/instance-admin/field-supervision')
	await expect(page.getByTestId('field-usage-people')).toBeVisible()
	await expect(page.getByTestId('field-usage-versions')).toBeVisible()
	await expect(page.getByRole('heading', { name: /^Trackers en service/ })).toBeVisible()
	await expect(page.getByRole('button', { name: /^Tous \d+$/ })).toHaveAttribute(
		'aria-pressed',
		'true',
	)
	await page.getByRole('button', { name: /^Sans position \d+$/ }).click()
	await expect(page).toHaveURL('/instance-admin/field-supervision?tier=silent')
	await expect(page.getByRole('table')).toBeVisible()
})

const MODES = [
	{ name: 'clair', theme: 'light', language: 'fr' },
	{ name: 'sombre', theme: 'dark', language: 'fr' },
	{ name: 'en', theme: 'light', language: 'en' },
] as const

for (const mode of MODES) {
	test(`Administration d’instance : captures et axe de trois écrans, ${mode.name}`, async ({
		page,
	}) => {
		const suffix = crypto.randomUUID().slice(0, 8)
		const name = `Dana Lefèvre ${suffix}`
		await seed(page, name)
		await page.evaluate(
			([theme, language]) => {
				window.localStorage.setItem('faufil-theme', theme)
				window.localStorage.setItem('faufil-language', language)
			},
			[mode.theme, mode.language] as const,
		)

		await page.goto('/instance-admin/users')
		await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
		await page.getByRole('searchbox').fill(suffix)
		await expect(page.getByRole('row')).toHaveCount(2, SLOW_LIST)
		await capture(page, `admin-06-adminusers-${mode.name}`)

		await page.getByRole('link', { name }).click()
		await expect(page.getByRole('heading', { name })).toBeVisible()
		await capture(page, `admin-07-adminuserfiche-${mode.name}`)

		await page.goto('/instance-admin/field-supervision')
		await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
		await capture(page, `admin-08-adminterrain-${mode.name}`)
	})
}

async function capture(page: Page, name: string) {
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, `${name}.png`), animations: 'disabled' })
	// The Organisation and Opération selects can list the whole shared database: axe would
	// spend minutes on their options. The selects themselves are labelled.
	const results = await new AxeBuilder({ page }).exclude('select').analyze()
	expect(
		results.violations.map(
			(violation) =>
				`${name} ${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
		),
	).toEqual([])
}
