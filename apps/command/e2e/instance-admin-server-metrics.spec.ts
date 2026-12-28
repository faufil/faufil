import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { expect, test } from '@playwright/test'

import { loginAsNewUser } from './test-helpers'

const execFileAsync = promisify(execFile)

test.use({ locale: 'fr-FR' })

// The "Serveur" tab shows its four blocks from points inserted in the database
// (no node-exporter runs under Playwright). The API under test is started with
// NAVIS_NODE_EXPORTER_URL set (playwright.config.ts), otherwise the screen would, rightly,
// say the collection is not configured.
test('Administration d’instance : Serveur, Santé résume l’état puis affiche Machine et Faufil', async ({
	page,
}) => {
	// The seed replaces every point, so earlier runs' restarts don't add to this one's.
	await execFileAsync('pnpm', ['--filter', '@faufil/api', 'seed:e2e-server-metrics'])

	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/instance-admin')
	await page.getByRole('link', { name: 'Serveur', exact: true }).click()
	await expect(page).toHaveURL('/instance-admin/server')

	// (mockup admin-11) — the sentence on top: nothing in the seed crosses a threshold.
	await expect(page.getByTestId('server-health-line')).toContainText('Tout va bien.')
	await expect(page.getByTestId('server-metrics-cpu')).toContainText('cœur sur 4')
	await expect(page.getByTestId('server-metrics-memory')).toContainText('2 Go sur 8')
	await expect(page.getByTestId('server-metrics-disk')).toContainText('Go sur 100')

	// The Faufil cards (API, database) and the services read the same inserted points.
	await expect(page.getByTestId('server-metrics-navis')).toBeVisible()
	await expect(page.getByTestId('server-metrics-navis-requests')).toContainText(
		'Requêtes par minute',
	)
	await expect(page.getByTestId('server-metrics-navis-dbSize')).toContainText('Taille de la base')
	await expect(page.getByTestId('server-metrics-navis-service-postgres')).toBeVisible()
	await expect(page.getByTestId('server-metrics-navis-service-api')).toContainText('1 redémarrage')

	// Without NAVIS_NETWORK_CAPACITY_MBPS the screen says the line's throughput is undeclared.
	await expect(page.getByTestId('server-metrics-network-capacity')).toContainText('non déclaré')

	// The period selector re-reads the series (hourly aggregate beyond 24 h).
	await page.getByTestId('server-metrics-period-7d').click()
	await expect(page.getByTestId('server-metrics-period-7d')).toHaveAttribute('aria-pressed', 'true')
})
