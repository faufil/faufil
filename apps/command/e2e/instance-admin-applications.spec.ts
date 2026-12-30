import path from 'node:path'
import { expect, test } from '@playwright/test'

import { loginAsNewUser } from './test-helpers'

test.use({ locale: 'fr-FR' })

// Declare a website Application, see its secret once, disable it. The
// form and the secret live in a dialog, and disabling sits in the row's ⋯. The captures go
// in the PR description.
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'2239-applications',
)

test('Administration d’instance : déclarer et désactiver une application', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	await page.goto('/instance-admin/access/applications')
	await expect(page.getByRole('heading', { name: 'Applications' })).toBeVisible()
	const qgis = page.getByRole('row').filter({ hasText: 'QGIS' })
	await expect(qgis.getByText('Logiciel installé')).toBeVisible()
	await expect(page.getByText('faufil-qgis')).toHaveCount(0)

	const name = `Tableau ${Date.now()}`
	await page.getByRole('button', { name: 'Déclarer une application' }).click()
	const declare = page.getByRole('dialog')
	await declare.getByLabel('Nom').fill(name)
	await declare.getByLabel('Site web').check()
	const redirects = declare.getByLabel('Adresses de retour, une par ligne')
	await redirects.fill('http://exemple.org/callback')
	await expect(declare.getByText(/Adresse refusée : http:\/\/exemple\.org\/callback/)).toBeVisible()
	await declare.getByLabel('Voir vos opérations').check()
	await declare.getByLabel('Voir les calques').check()
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'adresse-refusee.png'), fullPage: true })

	await redirects.fill('https://exemple.org/callback')
	await declare.getByRole('button', { name: 'Déclarer', exact: true }).click()
	await expect(declare.getByText(`${name} est déclarée`)).toBeVisible()
	await expect(declare.getByText('Secret montré une seule fois')).toBeVisible()
	await expect(declare.getByText(/^fcs_.*•/)).toBeVisible()
	await declare.getByRole('button', { name: 'Afficher' }).click()
	await expect(declare.getByText(/^fcs_[^•]+$/)).toBeVisible()
	// Let the field's border transition finish before the capture.
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'secret-affiche.png'), fullPage: true })

	await declare.getByLabel("J'ai copié le secret").check()
	await declare.getByRole('button', { name: 'Terminer' }).click()
	await expect(page.getByText(/^fcs_/)).toHaveCount(0)

	const row = page.getByRole('row').filter({ hasText: name })
	await expect(row.getByText('Site web')).toBeVisible()
	await row.getByRole('button', { name: `Actions pour ${name}` }).click()
	await expect(page.getByRole('menuitem', { name: "Copier l'identifiant" })).toBeVisible()
	await page.getByRole('menuitem', { name: 'Désactiver' }).click()
	const dialog = page.getByRole('alertdialog')
	await expect(dialog.getByText(/refusée dès son prochain appel/)).toBeVisible()
	// The dialog fades in.
	await page.waitForTimeout(300)
	await page.screenshot({ path: path.join(CAPTURE_DIR, 'desactiver.png') })
	await dialog.getByRole('button', { name: 'Désactiver' }).click()
	await expect(row.getByText('Désactivée')).toBeVisible()
	await row.getByRole('button', { name: `Actions pour ${name}` }).click()
	await expect(page.getByRole('menuitem', { name: 'Réactiver' })).toBeVisible()
})
