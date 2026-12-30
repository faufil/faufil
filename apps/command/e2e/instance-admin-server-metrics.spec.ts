import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { type Page, expect, test } from '@playwright/test'

import { loginAsNewUser } from './test-helpers'

const execFileAsync = promisify(execFile)
test.use({ locale: 'fr-FR' })
// One shared table: the cases run one after the other.
test.describe.configure({ mode: 'serial' })

// Santé from points inserted in the database (no node-exporter runs under Playwright). The API
// under test has FAUFIL_NODE_EXPORTER_URL set (playwright.config.ts), else the screen would
// rightly say the collection is not configured.
async function openHealth(page: Page, scenario: 'normal' | 'alert' | 'stale') {
	await execFileAsync('pnpm', ['--filter', '@faufil/api', 'seed:e2e-server-metrics', scenario])
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')
	await page.goto('/instance-admin')
	const menu = page.getByRole('navigation', { name: "Administration d'instance" })
	await menu.getByRole('link', { name: 'Santé' }).click()
	await expect(page).toHaveURL('/instance-admin/server')
	return page.getByTestId('server-health-line')
}

test('Santé : tout va bien, Maintenant et ses pics, Évolution', async ({ page }) => {
	await expect(await openHealth(page, 'normal')).toContainText('Tout va bien.')
	await expect(page.getByTestId('server-metrics-cpu')).toContainText('cœur sur 4')
	await expect(page.getByTestId('server-metrics-memory')).toContainText('Pic sur 24 h : 2 Go')
	await expect(page.getByTestId('server-metrics-memory')).toHaveAttribute('data-level', 'ok')
	await expect(page.getByTestId('server-metrics-network-capacity')).toContainText('non déclaré')
	await expect(page.getByTestId('server-metrics-curve-memory')).toContainText('pic 2 Go')
	await expect(page.getByTestId('server-metrics-navis-requests')).toContainText('pic 239')
	await expect(page.getByTestId('server-metrics-navis-service-api')).toContainText('1 redémarrage')

	// « Maintenant » stays whatever the period (hourly points beyond 24 h).
	await page.getByTestId('server-metrics-period-7d').click()
	await expect(page.getByTestId('server-metrics-period-7d')).toHaveAttribute('aria-pressed', 'true')
	await expect(page.getByTestId('server-metrics-cpu')).toContainText('cœur sur 4')
})

test('Santé : la mémoire en alerte, dite par la phrase et la couleur', async ({ page }) => {
	const banner = await openHealth(page, 'alert')
	await expect(banner).toContainText('Mémoire utilisée à 94 %. Dernière mesure.')
	await expect(page.getByTestId('server-metrics-memory')).toHaveAttribute('data-level', 'alert')
	await expect(page.getByTestId('server-metrics-cpu')).toHaveAttribute('data-level', 'ok')
})

test('Santé : sans mesure récente, aucun chiffre dans Maintenant', async ({ page }) => {
	await expect(await openHealth(page, 'stale')).toContainText('Aucune mesure depuis')
	await expect(page.getByTestId('server-metrics-cpu')).toHaveCount(0)
})
