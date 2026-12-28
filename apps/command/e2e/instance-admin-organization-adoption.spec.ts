import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

import { loginAsNewUser } from './test-helpers'

const execFileAsync = promisify(execFile)

// Every selector below is French — pin the browser's own locale, same
// precedent as instance-admin-attention-signals.spec.ts.
test.use({ locale: 'fr-FR' })

// The "Adoption par Organisation" encart and the Annuaire
// des Organisations behind "Tout voir". Screenshots captured here are compared
// by hand against
// docs/design-refs/administration-d-instance/renders/03-adoption.png and
// 03b-adoption-menu.png before the PR (the mandatory visual
// comparison against docs/design-refs/) — see the PR body for the side-by-side notes.
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'administration-d-instance',
	'impl',
)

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

test('Administration d’instance : encart « Adoption par Organisation » et Annuaire', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	const seed = await seedOrganizationAdoption()

	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/instance-admin')
	await expect(page).toHaveURL('/instance-admin')

	// The card keeps the six riskiest Organisations. Every spec of the run creates some, so
	// only the seeded one backdated 20 days is sure to be among them; a healthy one is
	// checked in the full list below.
	const card = page.getByTestId('organization-adoption-card')
	await expect(card.getByText('Adoption par Organisation', { exact: true })).toBeVisible()
	await expect(card.getByText(seed.neverUsedOrgName)).toBeVisible()
	await expect(card.getByText('Jamais utilisée depuis la création').first()).toBeVisible()

	// The ⋯ menu on the seeded "never used" row: single entry, opens the fiche.
	await page.getByRole('button', { name: `Actions pour ${seed.neverUsedOrgName}` }).click()
	const menu = page.getByRole('menu')
	await expect(menu.getByText(seed.neverUsedOrgName, { exact: true })).toBeVisible()
	await expect(menu.getByRole('menuitem')).toHaveCount(1)
	await expect(menu.getByRole('menuitem', { name: 'Ouvrir la fiche' })).toBeVisible()

	// Design 03b — menu open over the table.
	await card.scrollIntoViewIfNeeded()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '03b-adoption-menu.png') })

	await menu.getByRole('menuitem', { name: 'Ouvrir la fiche' }).click()
	await expect(page).toHaveURL(/\/instance-admin\/organizations\/.+/)
	await expect(page.getByRole('heading', { name: seed.neverUsedOrgName })).toBeVisible()

	// "Toutes les Organisations" from the card leads to the directory, also reachable
	// via the "Organisations" tab.
	await page.goto('/instance-admin')
	await page
		.getByTestId('organization-adoption-card')
		.getByRole('link', { name: 'Toutes les Organisations' })
		.click()
	await expect(page).toHaveURL('/instance-admin/organizations')
	const search = page.getByRole('searchbox', { name: 'Nom ou tag' })
	await search.fill(seed.activeOrgName)
	await expect(page.getByRole('row').filter({ hasText: seed.activeOrgName })).toContainText(
		'Active, Opération ouverte',
	)
	await search.fill(seed.dailyOrgName)
	await expect(page.getByRole('link', { name: seed.dailyOrgName })).toBeVisible()

	await page.goto('/instance-admin/operations')
	await page
		.getByRole('navigation', { name: "Administration d'instance" })
		.getByRole('link', { name: 'Organisations', exact: true })
		.click()
	await expect(page).toHaveURL('/instance-admin/organizations')
	// The URL updates before the route's content swaps in: wait for a marker unique
	// to the Organisations list.
	await page.getByRole('searchbox', { name: 'Nom ou tag' }).fill(seed.dailyOrgName)

	// The name opens the fiche (the row itself is no longer a link).
	await page.getByRole('link', { name: seed.dailyOrgName }).click()
	await expect(page).toHaveURL(/\/instance-admin\/organizations\/.+/)
	await expect(page.getByRole('heading', { name: seed.dailyOrgName })).toBeVisible()

	// Design 03 — the card itself, scrolled into view.
	await page.goto('/instance-admin')
	const cardForCapture = page.getByTestId('organization-adoption-card')
	await expect(cardForCapture.getByText(seed.neverUsedOrgName)).toBeVisible()
	await cardForCapture.scrollIntoViewIfNeeded()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '03-adoption.png') })
})
