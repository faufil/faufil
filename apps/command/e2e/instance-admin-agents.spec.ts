import path from 'node:path'
import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

test.use({ locale: 'fr-FR' })

// (mockups agents-14 to agents-19): create an Agent straight into an Organization,
// see its key once in « Brancher », then open its fiche. Captures go next to the mockups.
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

test('Accès externes : créer un agent, le brancher, ouvrir sa fiche', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	const { orgName } = await createOrgAndEnter(page, 'Secours du Val')

	await page.goto('/instance-admin/access/agents')
	await expect(page.getByRole('heading', { name: 'Agents' })).toBeVisible()

	const name = `Agent debug ${Date.now()}`
	// An empty list repeats the action under the headers: the page header's comes first.
	await page.getByRole('button', { name: 'Créer un agent' }).first().click()
	const create = page.getByRole('dialog')
	await create.getByLabel('Nom').fill(name)
	await create.getByLabel(orgName).check()
	await expect(create.getByLabel(`Rôle dans ${orgName}`)).toHaveValue('EDITOR')
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'agents-15-creer.png') })
	await create.getByRole('button', { name: 'Créer et brancher' }).click()

	const connect = page.getByRole('dialog', { name: `Brancher « ${name} »` })
	await expect(connect.getByText(`Entré dans ${orgName} comme Éditeur.`)).toBeVisible()
	await expect(connect.getByText('Clé montrée une seule fois')).toBeVisible()
	await expect(connect.getByText(/claude mcp add --transport http faufil/)).toBeVisible()
	await expect(connect.getByText(/En attente du premier appel/)).toBeVisible()
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'agents-16-brancher.png') })
	await connect.getByRole('tab', { name: 'Connecteur Claude' }).click()
	await expect(connect.getByText('Adresse du serveur')).toBeVisible()
	await connect.getByRole('tab', { name: 'Autre client MCP' }).click()
	await expect(connect.getByText('HTTP (Streamable)')).toBeVisible()

	const done = connect.getByRole('button', { name: 'Terminer' })
	await expect(done).toBeDisabled()
	await connect.getByLabel("J'ai copié la clé").check()
	await done.click()
	await expect(connect).toHaveCount(0)

	const row = page.getByRole('row').filter({ hasText: name })
	await expect(row.getByRole('link', { name: orgName })).toBeVisible()
	await expect(row.getByText('Éditeur', { exact: true })).toBeVisible()
	await expect(row.getByText('aucun', { exact: true })).toBeVisible()
	await expect(row.getByText('Actif', { exact: true })).toBeVisible()
	await row.getByRole('button', { name: `Actions pour ${name}` }).click()
	await expect(page.getByRole('menuitem', { name: 'Désactiver partout' })).toBeVisible()
	// The menu fades in.
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'agents-14-agents.png') })
	await page.getByRole('menuitem', { name: 'Ouvrir la fiche' }).click()

	await expect(page.getByRole('heading', { name })).toBeVisible()
	await expect(page.getByText('Actif', { exact: true })).toBeVisible()
	await expect(page.getByLabel(`Rôle dans ${orgName}`)).toHaveValue('EDITOR')
	await expect(page.getByText('Dernières actions')).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'agents-19-fiche.png'), fullPage: true })

	const renamed = `${name} bis`
	await page.getByRole('button', { name: 'Renommer' }).click()
	const rename = page.getByRole('dialog')
	await rename.getByLabel('Nom').fill(renamed)
	await rename.getByRole('button', { name: 'Renommer' }).click()
	await expect(page.getByRole('heading', { name: renamed })).toBeVisible()

	await page.getByRole('button', { name: 'Désactiver partout' }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Désactiver partout' }).click()
	await expect(page.getByText('Désactivé', { exact: true })).toBeVisible()
	await expect(page.getByRole('button', { name: 'Réactiver' })).toBeVisible()
})
