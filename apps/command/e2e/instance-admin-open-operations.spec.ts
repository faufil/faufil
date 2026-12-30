import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

import { loginAsNewUser } from './test-helpers'

const execFileAsync = promisify(execFile)

// Every selector below is French — pin the browser's own locale, same
// precedent as instance-admin-attention-signals.spec.ts.
test.use({ locale: 'fr-FR' })

// « Opérations ouvertes » on the Vue d'ensemble, the Opérations page with its columns, and the
// state of each Organisation in Organisations. The captures are compared by hand with
// docs/design-refs/2832-administration-instance-v2/renders/01-main.png and 07-operations.png.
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

interface SeedResult {
	neverUsedOrgName: string
	incompleteOrgName: string
	silentAssetsOrgName: string
	activeOrgName: string
	activeOrgId: string
	dailyOrgName: string
}

// Seeds every health rule server-side — same rationale as
// seed-e2e-attention-signals.ts: a backdated `createdAt`, a never-reporting
// Asset and a fresh one are out of reach of a UI-driven Playwright flow, or
// would duplicate other specs' own long setup for a single capture.
async function seedOrganizationAdoption(): Promise<SeedResult> {
	const { stdout } = await execFileAsync('pnpm', [
		'--filter',
		'@faufil/api',
		'seed:e2e-org-adoption',
	])
	const lastLine = stdout.trim().split('\n').at(-1)
	if (!lastLine) throw new Error('seed:e2e-org-adoption produced no output')
	return JSON.parse(lastLine) as SeedResult
}

test('Administration d’instance : Opérations ouvertes, page Opérations et état des Organisations', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	const seed = await seedOrganizationAdoption()

	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	// The block of the Vue d'ensemble: the table of the Opérations page, no ⋯ menu.
	await page.goto('/instance-admin')
	const card = page.getByTestId('open-operations-card')
	await expect(card.getByRole('heading', { name: 'Opérations ouvertes' })).toBeVisible()
	await expect(card.getByRole('columnheader', { name: 'Moyens à jour' })).toBeVisible()
	await expect(card.getByRole('row').nth(1)).toBeVisible()
	expect(await card.getByRole('row').count()).toBeLessThanOrEqual(7)
	await expect(card.getByRole('button', { name: /^Actions pour/ })).toHaveCount(0)

	// « Toutes les Opérations » opens the page on the open ones.
	await card.getByRole('link', { name: 'Toutes les Opérations' }).click()
	await expect(page).toHaveURL('/instance-admin/operations')
	await expect(page.getByRole('button', { name: /^Ouvertes \d+$/ })).toHaveAttribute(
		'aria-pressed',
		'true',
	)
	const chips = page.getByRole('group', { name: 'Statut' }).getByRole('button')
	await expect(chips.first()).toHaveText(/^Ouvertes/)
	await expect(chips.last()).toHaveText(/^Toutes/)

	// Half or more of the Moyens fresh, then none of two.
	const organization = page.getByLabel('Organisation', { exact: true })
	await organization.selectOption({ label: seed.activeOrgName })
	const activeRow = page.getByRole('row').filter({ hasText: seed.activeOrgName })
	await expect(activeRow.getByRole('meter', { name: 'Moyens à jour : 1 sur 1' })).toBeVisible()
	await expect(activeRow.getByRole('img', { name: '1 participant' })).toBeVisible()
	await expect(activeRow.getByText('Réelle')).toHaveCount(0)
	await organization.selectOption({ label: seed.silentAssetsOrgName })
	const silentRow = page.getByRole('row').filter({ hasText: seed.silentAssetsOrgName })
	await expect(silentRow.getByRole('meter', { name: 'Moyens à jour : 0 sur 2' })).toBeVisible()

	// A closed or preparing Operation has no « Moyens à jour ».
	await organization.selectOption({ label: seed.dailyOrgName })
	await page.getByRole('button', { name: /^Toutes \d+$/ }).click()
	await expect(page).toHaveURL(/status=ALL/)
	const dailyRow = page.getByRole('row').filter({ hasText: seed.dailyOrgName }).first()
	await expect(dailyRow.getByText('sans objet')).toBeVisible()
	// A saved address keeps its filter.
	await page.reload()
	await expect(page.getByRole('button', { name: /^Toutes \d+$/ })).toHaveAttribute(
		'aria-pressed',
		'true',
	)

	await page.goto('/instance-admin/operations')
	await expect(page.getByRole('row').nth(1)).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '07-operations.png'), fullPage: true })

	// The state of each Organisation now reads in Organisations, with its ⋯ menu.
	await page.goto('/instance-admin/organizations')
	const search = page.getByRole('searchbox', { name: 'Nom ou tag' })
	await search.fill(seed.neverUsedOrgName)
	await expect(page.getByRole('row').filter({ hasText: seed.neverUsedOrgName })).toContainText(
		'Jamais utilisée',
	)
	await page.getByRole('button', { name: `Actions pour ${seed.neverUsedOrgName}` }).click()
	const menu = page.getByRole('menu')
	await expect(menu.getByRole('menuitem')).toHaveCount(1)
	await menu.getByRole('menuitem', { name: 'Ouvrir la fiche' }).click()
	await expect(page).toHaveURL(/\/instance-admin\/organizations\/.+/)
	await expect(page.getByRole('heading', { name: seed.neverUsedOrgName })).toBeVisible()

	await page.goto('/instance-admin/organizations')
	await search.fill(seed.activeOrgName)
	await expect(page.getByRole('row').filter({ hasText: seed.activeOrgName })).toContainText(
		'Opération ouverte',
	)
})

test('Administration d’instance : Vue d’ensemble en sombre', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [
		THEME_STORAGE_KEY,
		'dark',
	] as const)
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await page.goto('/instance-admin')
	await expect(page.getByTestId('open-operations-card').getByRole('row').nth(1)).toBeVisible()
	await expect(page.getByTestId('attention-signals-card').getByText('Chargement…')).toHaveCount(0)
	await expect(page.getByTestId('instance-stats-tile-assets')).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '18-main-sombre.png'), fullPage: true })
})
