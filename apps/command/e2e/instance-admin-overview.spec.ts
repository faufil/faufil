import path from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { type Locator, type Page, expect, test } from '@playwright/test'

import { loginAsNewUser } from './test-helpers'

// The menu on the left, one h1 per page, the page in the browser tab, old
// addresses redirected, the phone menu. The captures are compared by hand with
// docs/design-refs/2832-administration-instance-v2/renders/ (menu and title only).
//
// `loginAsNewUser` provisions its e2e user as an Instance Manager.
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'2832-administration-instance-v2',
	'impl',
)

// lib/use-theme.ts reads the theme from this key.
const THEME_STORAGE_KEY = 'faufil-theme'

// Each entry, the address it opens and the h1 of that page.
const ENTRIES: [string, string, string][] = [
	["Vue d'ensemble", '/instance-admin', "Vue d'ensemble"],
	['Organisations', '/instance-admin/organizations', 'Organisations'],
	['Invitations', '/instance-admin/organizations/invitations', 'Invitations'],
	['Utilisateurs', '/instance-admin/users', 'Utilisateurs'],
	['Opérations', '/instance-admin/operations', 'Opérations'],
	['Terrain', '/instance-admin/field-supervision', 'Terrain'],
	['Retours', '/instance-admin/journal/feedback', 'Retours'],
	['Actions', '/instance-admin/journal/actions', 'Actions'],
	["Registre d'instance", '/instance-admin/journal/registry', "Registre d'instance"],
	['Agents', '/instance-admin/access/agents', 'Agents'],
	['Applications', '/instance-admin/access/applications', 'Applications'],
	["Clés d'API", '/instance-admin/access/api-keys', "Clés d'API"],
	['Santé', '/instance-admin/server', 'Santé'],
	['Données', '/instance-admin/server/data', 'Données'],
]

const menuOf = (page: Page) => page.getByRole('navigation', { name: "Administration d'instance" })
const entryOf = (page: Page, name: string) =>
	menuOf(page).getByRole('link', { name: new RegExp(`^${name}\\s*\\d*$`) })

test('Administration d’instance : menu à gauche, un h1 par page, anciennes adresses', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	const { email } = await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/instance-admin')
	await expect(page.getByText(/Actualisé il y a \d+ s/)).toBeVisible()
	await expect(page.getByRole('link', { name: 'Inviter une Organisation' })).toHaveCount(0)
	await expect(page.getByTestId('instance-stats-tiles')).toBeVisible()
	await expect(page.getByTestId('open-operations-card').getByRole('row').nth(1)).toBeVisible()
	await expect(page.getByTestId('attention-signals-card').getByText('Chargement…')).toHaveCount(0)
	await page.screenshot({ path: path.join(CAPTURE_DIR, '01-main.png'), fullPage: true })

	// Every entry opens its page, is the only one marked, and the page has one h1.
	for (const [name, url, title] of ENTRIES) {
		await entryOf(page, name).click()
		await expect(page).toHaveURL(url)
		// A page swaps in once its first query answers: the URL changes before that.
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(`^${title}`), {
			timeout: 30_000,
		})
		await expect(page).toHaveTitle(`${name} · Administration d'instance`)
		await expect(entryOf(page, name)).toHaveAttribute('aria-current', 'page')
		await expect(menuOf(page).locator('[aria-current="page"]')).toHaveCount(1)
	}
	// « Actualisé » belongs to the Vue d'ensemble only.
	await expect(page.getByText(/Actualisé il y a/)).toHaveCount(0)

	// The invitation action sits on Organisations and Invitations.
	await entryOf(page, 'Organisations').click()
	await expect(page.getByRole('link', { name: 'Inviter une Organisation' })).toBeVisible()
	await entryOf(page, 'Invitations').click()
	await expect(page.getByRole('link', { name: 'Inviter une Organisation' })).toBeVisible()

	// Gestionnaires d'instance are a view of Utilisateurs, and a fiche keeps its entry.
	await entryOf(page, 'Utilisateurs').click()
	await page.getByRole('button', { name: /^Gestionnaires d'instance/ }).click()
	await expect(page).toHaveURL('/instance-admin/users?view=managers')
	await expect(entryOf(page, 'Utilisateurs')).toHaveAttribute('aria-current', 'page')
	await page.screenshot({ path: path.join(CAPTURE_DIR, '02-utilisateurs.png') })
	await page.getByRole('button', { name: /^Tous/ }).click()
	await page.getByRole('searchbox', { name: 'Nom ou e-mail' }).fill(email)
	// The list filters after a pause: wait for the one match before opening it.
	await expect(page.getByRole('link', { name: 'E2E Test User' })).toHaveCount(1)
	await page.getByRole('link', { name: 'E2E Test User' }).click()
	await expect(page).toHaveURL(/\/instance-admin\/users\/.+/)
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E Test User')
	await expect(entryOf(page, 'Utilisateurs')).toHaveAttribute('aria-current', 'page')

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
	await expect(entryOf(page, 'Données')).toHaveAttribute('aria-current', 'page')
})

test('Administration d’instance : écran bas, le menu défile seul', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 640 })
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await page.goto('/instance-admin')

	const last = entryOf(page, 'Données')
	await last.scrollIntoViewIfNeeded()
	await expect(last).toBeInViewport()
	await last.click()
	await expect(page).toHaveURL('/instance-admin/server/data')
})

test('Administration d’instance : sur téléphone, le menu derrière un bouton', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 })
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await page.goto('/instance-admin/access/api-keys')

	await expect(menuOf(page)).toHaveCount(0)
	const open = page.getByRole('button', { name: 'Ouvrir le menu' })
	// The button and the title stay inside the screen (the page under them is unchanged).
	const fits = async (locator: Locator) => {
		const box = await locator.boundingBox()
		expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true)
	}
	await fits(open)
	await fits(page.getByRole('heading', { level: 1 }))

	await open.click()
	const dialog = page.getByRole('dialog', { name: "Administration d'instance" })
	await expect(dialog.getByRole('link')).toHaveCount(ENTRIES.length)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'telephone-menu.png') })
	await page.keyboard.press('Escape')
	await expect(dialog).toHaveCount(0)

	await open.click()
	await dialog.getByRole('link', { name: /^Utilisateurs/ }).click()
	await expect(page).toHaveURL('/instance-admin/users')
	await expect(dialog).toHaveCount(0)
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Utilisateurs/)
	await fits(open)
	await fits(page.getByRole('heading', { level: 1 }))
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
		await expect(page.getByTestId('open-operations-card')).toBeVisible()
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
