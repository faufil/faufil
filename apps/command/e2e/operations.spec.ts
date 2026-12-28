import { expect, test } from '@playwright/test'

import { expectOperationNameInBreadcrumb } from './operation-name'
import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

test('creates an Operation under an Organization, then a Team and an Asset under that Operation', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	// An org card's title links into the org; the org detail page opens on its
	// Operations tab by default (OrganizationDetailPage's initial activeTab), so the
	// Operations list — heading + "Créer une opération" — is right there, no extra
	// "Opérations" link to click.
	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()
	await expect(page.getByRole('heading', { name: 'Opérations' })).toBeVisible()

	const opName = `E2E Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await expect(page.getByText(opName)).toBeVisible()

	// Operations are rows (OperationListItem), each titling a link to the operation
	// workspace — enter via that name link (no "Voir" affordance anymore).
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()
	await expect(page.getByText('Préparation')).toBeVisible()
	// REAL is the unmarked default (only TRAINING gets a badge, ADR — see
	// OperationMeta) — a REAL Operation shows no type badge at all.
	await expect(page.getByText('Réelle')).not.toBeVisible()

	const breadcrumb = page.getByRole('navigation', { name: "Fil d'Ariane" })
	await expect(breadcrumb.getByText(orgName)).toBeVisible()
	await expect(breadcrumb.getByText(opName)).toBeVisible()

	// Team/Asset/Membres CRUD lives in the Paramètres tab of the operation
	// workspace, now split into labelled sub-sections (ParametresNav). Paramètres
	// opens on "Informations"; the Équipes / Moyens sub-sections carry the create
	// buttons. The sub-nav lives in the "Paramètres" sidebar — scope to it so
	// its "Équipes" button doesn't collide with the icon rail's "Équipes" tab.
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })

	const teamName = `E2E Team ${crypto.randomUUID()}`
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer une équipe' }).click()
	await page.getByLabel('Nom').fill(teamName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une équipe' }).click()
	await expect(page.getByText(teamName)).toBeVisible()

	const assetName = `E2E Asset ${crypto.randomUUID()}`
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer un moyen' }).click()
	await page.getByLabel('Nom').fill(assetName)
	// Type is now a <select> defaulting to the Operation's first AssetType,
	// seeded from the org's templates — pick "Véhicule" explicitly.
	await page.getByLabel('Type').selectOption({ label: 'Véhicule' })
	await page.getByRole('dialog').getByLabel('Statut').selectOption({ label: 'Actif' })
	// Not `exact: false` (the default) — the icon rail's "Équipes" tab button
	// aria-label substring-matches "Équipe" too.
	await page.getByLabel('Équipe', { exact: true }).selectOption({ label: teamName })
	await page.getByRole('dialog').getByRole('button', { name: 'Créer un moyen' }).click()

	// Moyens render as grid rows under their Équipe's section; scope to a row by the
	// name it carries. Row actions live in the row's « Actions » (⋯) menu.
	const rowByText = (name: string) => page.locator('section div.grid').filter({ hasText: name })
	const runRowAction = async (name: string, action: string) => {
		await rowByText(name).getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: action }).click()
	}
	await expect(rowByText(assetName)).toBeVisible()
	// Scope to the row + exact — "Véhicule" also appears in the Type <select>'s options
	// (including "Véhicule lourd").
	await expect(rowByText(assetName).getByText('Véhicule', { exact: true })).toBeVisible()

	// Edit the Asset (⋯ menu: Modifier / Supprimer).
	const updatedAssetName = `${assetName} (modifié)`
	await runRowAction(assetName, 'Modifier')
	const editAssetDialog = page.getByRole('dialog')
	await editAssetDialog.getByLabel('Nom').fill(updatedAssetName)
	await editAssetDialog.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(rowByText(updatedAssetName)).toBeVisible()

	// Delete the Team while it still holds the Asset: the Asset moves to « Aucune équipe »
	// right away (the auto-created default "Équipe 1" stays). Header menu comes first.
	await page
		.getByRole('region', { name: teamName })
		.getByRole('button', { name: 'Actions' })
		.first()
		.click()
	await page.getByRole('menuitem', { name: 'Supprimer' }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
	await expect(page.getByRole('region', { name: teamName })).toHaveCount(0)
	await expect(
		page.getByRole('region', { name: 'Aucune équipe' }).getByText(updatedAssetName),
	).toBeVisible()

	// Delete the Asset
	await runRowAction(updatedAssetName, 'Supprimer')
	await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click()
	await expect(rowByText(updatedAssetName)).toHaveCount(0)

	// Edit the Operation: in Général the name saves on its own, with Enter.
	await settingsNav.getByRole('link', { name: 'Général' }).click()
	const updatedOpName = `${opName} (modifié)`
	await page.getByLabel('Nom').fill(updatedOpName)
	await page.getByLabel('Nom').press('Enter')
	await expectOperationNameInBreadcrumb(page, updatedOpName)

	// Delete the Operation from the danger zone, its name typed back: redirects back
	// to the Organization's Operations list.
	await page.getByRole('button', { name: 'Supprimer…' }).click()
	const deletion = page.getByRole('dialog')
	await deletion.getByLabel('Recopier le nom de l’opération').fill(updatedOpName)
	await deletion.getByRole('button', { name: 'Supprimer définitivement' }).click()
	await expect(page.getByRole('heading', { name: 'Opérations' })).toBeVisible()
	await expect(page.getByText(updatedOpName)).not.toBeVisible()
})
