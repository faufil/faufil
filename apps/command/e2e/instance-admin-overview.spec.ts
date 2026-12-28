import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { loginAsNewUser } from './test-helpers'

// Eight sections, an h1, the section in the browser tab, no
// shared "Inviter une Organisation", old addresses redirected. The captures are
// compared by hand with docs/design-refs/2281-administration-instance/renders/
// admin-01-adminvue.png and admin-02-adminorgs.png (sub-tabs only, not the table).
//
// `loginAsNewUser` provisions its e2e user as an Instance Manager.
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'2281-administration-instance',
	'impl',
)

// lib/use-theme.ts reads the theme from this key.
const THEME_STORAGE_KEY = 'faufil-theme'

const SECTIONS = [
	"Vue d'ensemble",
	'Organisations',
	'Opérations',
	'Utilisateurs',
	'Terrain',
	'Journal',
	'Accès externes',
	'Serveur',
]

test('Administration d’instance : huit rubriques, titre h1, anciennes adresses', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	const { email } = await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/instance-admin')
	await expect(
		page.getByRole('heading', { level: 1, name: "Administration d'instance" }),
	).toBeVisible()
	await expect(page).toHaveTitle("Vue d'ensemble · Administration d'instance")
	await expect(page.getByText(/Dernière actualisation il y a \d+ s\./)).toBeVisible()
	await expect(page.getByRole('link', { name: 'Inviter une Organisation' })).toHaveCount(0)

	const topNav = page.getByRole('navigation', { name: "Administration d'instance" })
	await expect(topNav.getByRole('link')).toHaveText(SECTIONS)

	// The three blocks the Vue d'ensemble keeps, and none of the three it dropped.
	await expect(page.getByTestId('attention-signals-card')).toBeVisible()
	await expect(page.getByTestId('instance-stats-tiles')).toBeVisible()
	await expect(page.getByTestId('organization-adoption-card')).toBeVisible()
	for (const removed of ['Retours à traiter', 'Derniers comptes', 'Activité récente']) {
		await expect(page.getByText(removed, { exact: true })).toHaveCount(0)
	}
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'admin-01-adminvue.png'), fullPage: true })

	// Organisations has two sub-tabs, each with its icon and count.
	await topNav.getByRole('link', { name: 'Organisations', exact: true }).click()
	await expect(page).toHaveURL('/instance-admin/organizations')
	await expect(page).toHaveTitle("Organisations · Administration d'instance")
	const subNav = page.getByRole('navigation', { name: 'Organisations' })
	await expect(subNav.getByRole('link', { name: /^Organisations \d+$/ })).toHaveAttribute(
		'aria-current',
		'page',
	)
	await subNav.getByRole('link', { name: /^Invitations \d+$/ }).click()
	await expect(page).toHaveURL('/instance-admin/organizations/invitations')
	await expect(subNav.getByRole('link', { name: /^Invitations \d+$/ })).toHaveAttribute(
		'aria-current',
		'page',
	)
	await expect(page.getByRole('link', { name: 'Inviter une Organisation' })).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'admin-02-sous-onglets.png') })

	// A single-entry section has no sub-tabs.
	await topNav.getByRole('link', { name: 'Utilisateurs' }).click()
	await expect(page).toHaveURL('/instance-admin/users')
	await expect(page.getByRole('navigation', { name: 'Utilisateurs' })).toHaveCount(0)

	// Gestionnaires d'instance are a view of Utilisateurs.
	await page.getByRole('button', { name: /^Gestionnaires d'instance/ }).click()
	await expect(page).toHaveURL('/instance-admin/users?view=managers')
	await expect(topNav.getByRole('link', { name: 'Utilisateurs' })).toHaveAttribute(
		'aria-current',
		'page',
	)
	await page.getByRole('button', { name: /^Tous/ }).click()
	await expect(page).toHaveURL('/instance-admin/users')

	// The tab stays active on a user's fiche.
	await page.getByRole('searchbox', { name: 'Nom ou e-mail' }).fill(email)
	// The list filters after a pause: wait for the one match before opening it.
	await expect(page.getByRole('link', { name: 'E2E Test User' })).toHaveCount(1)
	await page.getByRole('link', { name: 'E2E Test User' }).click()
	await expect(page).toHaveURL(/\/instance-admin\/users\/.+/)
	await expect(topNav.getByRole('link', { name: 'Utilisateurs' })).toHaveAttribute(
		'aria-current',
		'page',
	)

	// Old addresses land on the new place, search kept.
	const moved: [string, string][] = [
		[
			'/instance-admin/org-invites?create=true',
			'/instance-admin/organizations/invitations?create=true',
		],
		['/instance-admin/managers', '/instance-admin/users?view=managers'],
		['/instance-admin/users/managers', '/instance-admin/users?view=managers'],
		['/instance-admin/feedback', '/instance-admin/journal/feedback'],
		['/instance-admin/recent-actions', '/instance-admin/journal/actions'],
		['/instance-admin/audit-log', '/instance-admin/journal/registry'],
		['/instance-admin/agents', '/instance-admin/access/agents'],
		['/instance-admin/applications', '/instance-admin/access/applications'],
		['/instance-admin/api-keys', '/instance-admin/access/api-keys'],
		['/instance-admin/data-purge', '/instance-admin/server/data'],
	]
	for (const [from, to] of moved) {
		await page.goto(from)
		await expect(page).toHaveURL(to)
	}
	await expect(
		page.getByRole('navigation', { name: 'Serveur' }).getByRole('link', { name: 'Données' }),
	).toHaveAttribute('aria-current', 'page')
})

for (const theme of ['light', 'dark'] as const) {
	test(`Administration d’instance : Vue d’ensemble sans erreur axe, thème ${theme}`, async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 })
		await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [
			THEME_STORAGE_KEY,
			theme,
		] as const)
		await loginAsNewUser(page)
		await expect(page).toHaveURL('/')
		await page.goto('/instance-admin')
		await expect(page.getByTestId('organization-adoption-card')).toBeVisible()
		await expect(page.getByTestId('instance-stats-tile-assets')).toBeVisible()

		const results = await new AxeBuilder({ page }).include('main').analyze()
		expect(
			results.violations.map(
				(violation) =>
					`${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
			),
		).toEqual([])
	})
}
