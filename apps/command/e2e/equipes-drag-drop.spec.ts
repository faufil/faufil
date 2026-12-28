import { type Locator, expect, test } from '@playwright/test'

import { dragOnto } from './drag-helpers'
import { createOrganizationInDialog } from './organization-helpers'
import { createAsset, loginAsNewUser } from './test-helpers'

// Open a Moyen's crew list and PROVE it opened.
//
// The toggle's accessible name is identical in both states (only the chevron rotates),
// so clicking it blindly is a toggle, not an "open": a row that was already expanded
// gets closed, and the crew this test is looking for is then "missing" for a reason
// that has nothing to do with the drop. Retrying against the panel's own testid makes
// the intent — "be open" — the thing that is actually asserted.
//
// A Moyen with no crew has no toggle at all, so there is nothing
// to open: its crew is visibly empty, which is what the caller then asserts.
async function expandCrew(asset: Locator) {
	const toggle = asset.getByRole('button', { name: 'Afficher les utilisateurs associés' })
	await expect(async () => {
		if ((await asset.getByTestId('asset-crew').count()) > 0) return
		if ((await toggle.count()) === 0) return
		await toggle.click()
		await expect(asset.getByTestId('asset-crew')).toBeVisible({ timeout: 1000 })
	}).toPass({ timeout: 10_000 })
}

// The regression this guards: with dnd-kit's default `rectIntersection`, the
// dragged row's full-width rect (not the pointer) chose the drop zone, so aiming at
// one Moyen assigned the User to the next one down. Two Moyens stacked in the same
// Team is the smallest fixture that tells "under the pointer" apart from "under the
// dragged row".
test('dropping a pool member on a Moyen assigns them to that Moyen, not its neighbour', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E DnD Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName, `DND-${crypto.randomUUID().slice(0, 8)}`)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E DnD Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()

	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const teamName = `E2E DnD Team ${crypto.randomUUID()}`
	const firstAssetName = `E2E DnD Moyen A ${crypto.randomUUID()}`
	const secondAssetName = `E2E DnD Moyen B ${crypto.randomUUID()}`

	// Team/Moyen creation lives in the Paramètres tab's sub-sections (scoped by its
	// "Paramètres" name); the icon rail (scoped by its unique "Paramètres"
	// tab) carries the operational Coordination tab used below for the drag&drop.
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	const railNav = page
		.locator('nav')
		.filter({ has: page.getByRole('link', { name: /^Paramètres$/ }) })

	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	await page.getByRole('button', { name: 'Créer une équipe' }).click()
	await page.getByLabel('Nom').fill(teamName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une équipe' }).click()
	await expect(page.getByText(teamName)).toBeVisible()

	// Both Moyens go into the same Team, stacked one above the other — the geometry
	// that made the offset visible in the first place.
	await settingsNav.getByRole('link', { name: 'Moyens et équipes' }).click()
	for (const assetName of [firstAssetName, secondAssetName]) {
		await createAsset(page, assetName, { team: teamName })
	}

	await railNav.getByRole('link', { name: /^Pilotage$/ }).click()
	// The pool ("Membres non affectés") and every drag handle only exist in edit mode.
	// Entered via the labelled "Modifier" button.
	await page.getByRole('button', { name: 'Modifier' }).click()

	const poolMember = page.getByTestId('pool-member-row').filter({ hasText: 'E2E Test User' })
	await expect(poolMember).toBeVisible()

	const firstAsset = page.getByTestId('asset-row').filter({ hasText: firstAssetName })
	const secondAsset = page.getByTestId('asset-row').filter({ hasText: secondAssetName })
	await expect(firstAsset).toBeVisible()
	await expect(secondAsset).toBeVisible()

	await dragOnto(page, poolMember, firstAsset)

	// Settle the assignment BEFORE touching the crew lists. Leaving the pool is
	// what proves the mutation reached the server, and it is also the moment the rows
	// re-render; expanding first meant the toggle could be clicked on a row that was
	// about to be replaced, leaving the subtree collapsed and the User "not found" for
	// reasons that had nothing to do with the drop this test is about.
	await expect(
		page.getByTestId('pool-member-row').filter({ hasText: 'E2E Test User' }),
	).toHaveCount(0)

	// A Moyen's crew list is collapsed by default — open both (where there is a crew to
	// open), so "absent from the neighbour" is a real assertion and not a hidden
	// subtree.
	for (const asset of [firstAsset, secondAsset]) {
		await expandCrew(asset)
	}

	// The User must appear under the Moyen that was aimed at, and nowhere else.
	await expect(firstAsset.getByText('E2E Test User')).toBeVisible()
	await expect(secondAsset.getByText('E2E Test User')).toHaveCount(0)
})
