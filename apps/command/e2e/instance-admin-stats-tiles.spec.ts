import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

import { loginAsNewUser } from './test-helpers'

const execFileAsync = promisify(execFile)

// Every selector below is French — pin the browser's own locale, same
// precedent as instance-admin-open-operations.spec.ts.
test.use({ locale: 'fr-FR' })

// The four numbers, second block of the Vue d'ensemble. The capture is compared by hand with
// docs/design-refs/2832-administration-instance-v2/renders/01-main.png.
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

interface SeedResult {
	orgName: string
	operationName: string
	freshAssetName: string
}

// Backdated Organisation `createdAt` and same-day `instance_stats_snapshots` rows
// are out of reach of a UI-driven Playwright flow (or would duplicate other
// specs' own long setup for a single capture) — same rationale as
// seed-e2e-org-adoption.ts.
async function seedInstanceStats(): Promise<SeedResult> {
	const { stdout } = await execFileAsync('pnpm', [
		'--filter',
		'@faufil/api',
		'seed:e2e-instance-stats',
	])
	const lastLine = stdout.trim().split('\n').at(-1)
	if (!lastLine) throw new Error('seed:e2e-instance-stats produced no output')
	return JSON.parse(lastLine) as SeedResult
}

test('Administration d’instance : encart des tuiles de chiffres', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await seedInstanceStats()

	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/instance-admin')
	await expect(page).toHaveURL('/instance-admin')

	const tiles = page.getByTestId('instance-stats-tiles')
	await expect(tiles).toBeVisible()

	const organizationsTile = page.getByTestId('instance-stats-tile-organizations')
	await expect(organizationsTile.getByText('Organisations', { exact: true })).toBeVisible()
	await expect(organizationsTile.getByText(/sur 30 jours/)).toBeVisible()

	const usersTile = page.getByTestId('instance-stats-tile-users')
	await expect(usersTile.getByText(/Utilisateurs · \d+ actifs?/)).toBeVisible()

	const operationsTile = page.getByTestId('instance-stats-tile-operations')
	await expect(operationsTile.getByText(/Opérations ouvertes · \d+ en préparation/)).toBeVisible()
	await expect(operationsTile.getByText(/sur 30 jours/)).toBeVisible()
	// One band of four numbers, without curves.
	await expect(tiles.locator('svg')).toHaveCount(0)

	const assetsTile = page.getByTestId('instance-stats-tile-assets')
	await expect(assetsTile.getByText('Moyens à jour', { exact: true })).toBeVisible()
	// The seed leaves at least one silent Asset (frais < total) — never both 100%
	// fresh, which would hide the "N Moyens sans position" line.
	await expect(assetsTile.getByText(/Moyens? sans position depuis plus de 2 min/)).toBeVisible()

	await tiles.scrollIntoViewIfNeeded()
	await tiles.screenshot({ path: path.join(CAPTURE_DIR, 'chiffres.png') })
})
