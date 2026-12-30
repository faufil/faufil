import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { type Page, expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

test.use({ locale: 'fr-FR' })
// The shared dev database holds over 100k Organisations from past runs: its full
// listing takes a while, so the Organisations list gets a long first wait.
test.setTimeout(300_000)
const SLOW_LIST = { timeout: 120_000 }

// Organisations, an Organisation's fiche, Invitations and Opérations in the shared
// table. The captures are compared by hand with docs/design-refs/2832-administration-instance-v2/
// renders/04-organisations, 05-fiche-organisation, 06-invitations and 20-organisations-sombre.
// `loginAsNewUser` provisions its e2e user as an Instance Manager.
const CAPTURE_DIR = path.resolve(
	__dirname,
	'../../../docs/design-refs/2832-administration-instance-v2/impl',
)

async function seed(page: Page, prefix: string, operationName: string) {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	const org = await createOrgAndEnter(page, prefix)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(operationName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByRole('link', { name: operationName, exact: true })).toBeVisible()
	return org
}

test('Administration d’instance : Organisations, fiche, Invitations, Opérations', async ({
	page,
}) => {
	const suffix = crypto.randomUUID().slice(0, 8)
	const operationName = `Trail des Deux Rives ${suffix}`
	const { orgName } = await seed(page, `Ligue Nature ${suffix}`, operationName)

	// Organisations: the search narrows to one row, whose name opens the fiche.
	await page.goto('/instance-admin/organizations')
	await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
	await page.getByRole('searchbox', { name: 'Nom ou tag' }).fill(suffix)
	const rows = page.getByRole('row')
	await expect(rows).toHaveCount(2)
	await expect(page.getByRole('button', { name: /^Toutes 1$/ })).toHaveAttribute(
		'aria-pressed',
		'true',
	)
	await page.getByRole('button', { name: /^Payante 0$/ }).click()
	await expect(page).toHaveURL('/instance-admin/organizations?tier=PAID')
	await expect(page.getByText('Aucune Organisation ne correspond.')).toBeVisible()
	await page.getByRole('button', { name: /^Toutes/ }).click()
	await page.getByRole('link', { name: orgName }).click()

	// Fiche: its member, its Operation, and « Changer de Palier » in a window.
	await expect(page.getByRole('heading', { name: orgName })).toBeVisible()
	await expect(page.getByRole('row').filter({ hasText: 'E2E Test User' })).toContainText('Admin')
	await expect(page.getByRole('link', { name: operationName })).toHaveAttribute(
		'href',
		/\/instance-admin\/operations\//,
	)
	await page.getByRole('button', { name: 'Changer de Palier' }).click()
	const tierDialog = page.getByRole('dialog', { name: 'Changer de Palier' })
	await tierDialog.getByLabel('Palier').selectOption('TRIAL')
	await tierDialog.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(tierDialog).toBeHidden()
	await expect(page.locator('header').getByText('Essai', { exact: true })).toBeVisible()

	// Invitations: the main action is on the two lists only, not on the fiche. The window
	// checks the address under its field, then the new invitation is listed and its ⋯
	// revokes it.
	await expect(page.getByRole('link', { name: 'Inviter une Organisation' })).toHaveCount(0)
	await page.getByRole('link', { name: /^Invitations/ }).click()
	await expect(page).toHaveURL('/instance-admin/organizations/invitations')
	await page.getByRole('link', { name: 'Inviter une Organisation' }).click()
	await expect(page).toHaveURL('/instance-admin/organizations/invitations?create=true')
	const dialog = page.getByRole('dialog', { name: 'Inviter une Organisation' })
	await dialog.getByLabel('E-mail de la personne').fill('pas-une-adresse')
	await dialog.getByRole('button', { name: "Créer l'invitation" }).click()
	await expect(dialog.getByText('Saisissez une adresse e-mail valide.')).toBeVisible()
	const inviteEmail = `invite-${suffix}@example.org`
	await dialog.getByLabel('E-mail de la personne').fill(inviteEmail)
	await dialog.getByLabel('Palier').selectOption('TRIAL')
	await expect(dialog.getByText(/^Essai : une Opération de 24 h/)).toBeVisible()
	await dialog.getByLabel('Envoyer le lien par e-mail').uncheck()
	await dialog.getByRole('button', { name: "Créer l'invitation" }).click()
	await expect(dialog).toBeHidden()
	await expect(page).toHaveURL('/instance-admin/organizations/invitations')
	const inviteRow = page.getByRole('row').filter({ hasText: inviteEmail })
	await expect(inviteRow).toContainText('En attente')
	await page.getByRole('button', { name: `Actions pour ${inviteEmail}` }).click()
	await page.getByRole('menuitem', { name: 'Révoquer' }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Révoquer' }).click()
	await expect(inviteRow).toContainText('Révoquée')

	// Opérations: the name search, and status chips counted by the server.
	await page.goto('/instance-admin/operations')
	await page.getByRole('searchbox', { name: "Nom de l'Opération" }).fill(suffix)
	await page.getByRole('button', { name: /^En préparation 1$/ }).click(SLOW_LIST) // opens on the open ones
	await expect(page.getByRole('row')).toHaveCount(2, SLOW_LIST)
	await expect(page.getByRole('row').nth(1)).toContainText(operationName)
	await page.getByRole('button', { name: /^Clôturées 0$/ }).click()
	await expect(page).toHaveURL('/instance-admin/operations?status=CLOSED')
	await expect(page.getByText('Aucune Opération.')).toBeVisible(SLOW_LIST)
})

const MODES = [
	{ name: 'clair', theme: 'light', language: 'fr' },
	{ name: 'sombre', theme: 'dark', language: 'fr' },
	{ name: 'en', theme: 'light', language: 'en' },
] as const

for (const mode of MODES) {
	test(`Administration d’instance : captures et axe des quatre écrans, ${mode.name}`, async ({
		page,
	}) => {
		const suffix = crypto.randomUUID().slice(0, 8)
		await seed(page, `Secours du Val ${suffix}`, `Exercice plan blanc ${suffix}`)
		await page.evaluate(
			([theme, language]) => {
				window.localStorage.setItem('faufil-theme', theme)
				window.localStorage.setItem('faufil-language', language)
			},
			[mode.theme, mode.language] as const,
		)

		// The invitations window hides the table behind it: that screen waits for the window.
		const screens = [
			{ file: '04-organisations', url: '/instance-admin/organizations', ready: 'table' },
			{ file: '06-invitations', url: '/instance-admin/organizations/invitations', ready: 'table' },
			{
				file: '06-invitations-fenetre',
				url: '/instance-admin/organizations/invitations?create=true',
				ready: 'dialog',
			},
			{ file: '07-operations', url: '/instance-admin/operations', ready: 'table' },
		] as const
		for (const screen of screens) {
			await page.goto(screen.url)
			await expect(page.getByRole(screen.ready)).toBeVisible(SLOW_LIST)
			await capture(page, `${screen.file}-${mode.name}`)
		}

		await page.goto('/instance-admin/organizations')
		await expect(page.getByRole('table')).toBeVisible(SLOW_LIST)
		await page.getByRole('searchbox').fill(suffix)
		await page.getByRole('link', { name: new RegExp(`Secours du Val ${suffix}`) }).click()
		await expect(page.getByRole('table').first()).toBeVisible()
		await capture(page, `05-fiche-organisation-${mode.name}`)
	})
}

async function capture(page: Page, name: string) {
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, `${name}.png`), animations: 'disabled' })
	// The Organisation select lists every Organisation of the shared database: axe would
	// spend minutes on its options. The selects themselves are labelled.
	const results = await new AxeBuilder({ page }).exclude('select').analyze()
	expect(
		results.violations.map(
			(violation) =>
				`${name} ${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
		),
	).toEqual([])
}
