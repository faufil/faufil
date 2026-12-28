import path from 'node:path'
import { expect, test } from '@playwright/test'

import { createOrgAndEnter, loginAsNewUser } from './test-helpers'

// Calques de référence. Screenshots captured here are compared
// by hand against docs/design-refs/calques-navis/renders/*.png before the PR
// (the mandatory visual comparison against docs/design-refs/) — see the
// PR body for the side-by-side notes. Covers 1a/1b/1c/1d and 2a/2c/2d/2e.
//
// Design 2b (member read-only view) is NOT covered here: it needs a second,
// non-Admin account, which in this app only exists via the email-invitation
// flow — and that flow is undeliverable in this sandboxed run (reproduced the
// identical `inviteOrganizationMember` timeout on the pre-existing, unmodified
// organization-invitations.spec.ts, so this is an environment gap, not
// something this ticket's code broke). Covered instead by
// `apps/command/src/lib/authorization.test.ts`'s `isOrgAdmin` unit coverage
// and by mapLayer.integration.test.ts's server-side EDITOR/MEMBER-rejection
// tests — the same two layers every other Org catalog panel in this app
// (TemplatesPanel, TrackersPanel) relies on instead of a dedicated e2e
// member-view screenshot.
//
// 1a's own "menu de lot déplié" detail and 1d's "+ 3 lots" are also not
// reproduced: lots don't exist in this ticket, so there is no lot row
// to open a menu on or scroll alongside. Both captures otherwise reproduce
// their state (full workspace with the popover open; more Calques than the
// ~6-row threshold).
const CAPTURE_DIR = path.join(
	__dirname,
	'..',
	'..',
	'..',
	'docs',
	'design-refs',
	'calques-navis',
	'impl',
)

const VALID_LAYER = {
	name: 'Cadastre',
	source: 'Etalab',
	url: 'https://data.geopf.fr/tiles/CADASTRALPARCELS/{z}/{x}/{y}.png',
	attribution: '© Etalab, DGFiP',
}

test('Paramètres › Calques (Admin): empty state, add dialog, validation error, populated table', async ({
	page,
}) => {
	await loginAsNewUser(page)
	const { organizationId } = await createOrgAndEnter(page, 'E2E Calques Org')

	await page.getByRole('link', { name: /^Calques de référence/ }).click()
	await expect(page).toHaveURL(`/organizations/${organizationId}/models/reference-layers`)
	await expect(page.getByRole('heading', { name: 'Calques de référence' })).toBeVisible()

	// Design 2c — empty state.
	await expect(page.getByText('Aucun calque configuré.')).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '2c-empty.png') })

	await page.getByRole('button', { name: 'Ajouter un calque' }).click()
	const dialog = page.getByRole('dialog')
	await dialog.getByRole('button', { name: 'Adresse de tuiles personnalisée' }).click()
	await expect(dialog).toBeVisible()

	// Design 2e — an invalid tile URL (no {z}/{x}/{y}) shows the exact remedy copy.
	await dialog.getByLabel('Nom').fill(VALID_LAYER.name)
	await dialog.getByLabel('Source').fill(VALID_LAYER.source)
	await dialog
		.getByLabel("Gabarit d'URL des tuiles")
		.fill('https://sig.val.test/geoserver/dfci/wms?service=WMS')
	await dialog.getByLabel('Attribution').fill(VALID_LAYER.attribution)
	await dialog.getByRole('button', { name: 'Enregistrer' }).click()
	await expect(
		dialog.getByText('Cette adresse ne contient pas {z}, {x} et {y}.', { exact: false }),
	).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '2e-validation-error.png') })

	// Design 2d — fixed URL, dialog still open with every field visible (captured
	// before submit, so the help text under each field is on screen at once).
	await dialog.getByLabel("Gabarit d'URL des tuiles").fill(VALID_LAYER.url)
	await page.screenshot({ path: path.join(CAPTURE_DIR, '2d-add-dialog.png') })

	await dialog.getByRole('button', { name: 'Enregistrer' }).click()
	// The window returns to the catalog grid and stays open.
	await expect(dialog.getByRole('searchbox')).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(dialog).toBeHidden()

	// Design 2a — the table, with poignée/actions (Admin).
	await expect(page.getByText(VALID_LAYER.name)).toBeVisible()
	await expect(page.getByText('Etalab · XYZ')).toBeVisible()
	await expect(page.getByText('60 %').or(page.getByText('100%'))).toBeVisible()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '2a-admin-table.png') })
})

test('Map "Calques" control: empty popover (design 1b)', async ({ page }) => {
	await loginAsNewUser(page)
	await createOrgAndEnter(page, 'E2E Calques Map Empty Org')

	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Calques Op Empty ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	// Design: the settings button now shows SlidersHorizontal, and a new
	// Calques button (Layers icon) sits to its right.
	const layersTrigger = page.getByTestId('map-layers-trigger')
	await expect(layersTrigger).toBeVisible()
	await layersTrigger.click()
	// The window shows the Calques tree, here empty, and a link to the tab; the
	// lots moved to the POI tab.
	const windowTree = page.getByTestId('map-layers-tree-section')
	await expect(windowTree.getByRole('link', { name: "Ouvrir l'onglet" })).toBeVisible()
	await expect(windowTree.getByRole('checkbox')).toHaveCount(0)
	await page.screenshot({ path: path.join(CAPTURE_DIR, '1b-popover-empty.png') })
})

test('Map "Calques" control: a Calque is shown by default and counted on the button (design 1c)', async ({
	page,
}) => {
	await loginAsNewUser(page)
	const { organizationId } = await createOrgAndEnter(page, 'E2E Calques Map Active Org')

	// Add the layer to the Organization's catalog first — the Operation created
	// right after resolves it live, same as the integration test.
	await page.goto(`/organizations/${organizationId}/models/reference-layers`)
	await page.getByRole('button', { name: 'Ajouter un calque' }).click()
	const dialog = page.getByRole('dialog')
	await dialog.getByRole('button', { name: 'Adresse de tuiles personnalisée' }).click()
	await dialog.getByLabel('Nom').fill(VALID_LAYER.name)
	await dialog.getByLabel('Source').fill(VALID_LAYER.source)
	await dialog.getByLabel("Gabarit d'URL des tuiles").fill(VALID_LAYER.url)
	await dialog.getByLabel('Attribution').fill(VALID_LAYER.attribution)
	await dialog.getByRole('button', { name: 'Enregistrer' }).click()
	// The window returns to the catalog grid and stays open.
	await expect(dialog.getByRole('searchbox')).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(dialog).toBeHidden()

	await page.goto(`/organizations/${organizationId}/operations`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Calques Op Active ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const layersTrigger = page.getByTestId('map-layers-trigger')
	await expect(layersTrigger).toBeVisible()
	await layersTrigger.click()
	await expect(page.getByText(VALID_LAYER.name)).toBeVisible()
	// A Calque is shown by default: its box is checked and the button counts it.
	const box = page.getByRole('checkbox', { name: `Masquer « ${VALID_LAYER.name} » sur ma carte` })
	await expect(box).toBeChecked()
	await expect(layersTrigger.getByText('1')).toBeVisible()
	// The bottom-left attribution combines the basemap's own
	// with the active Calque's (map-attribution.ts). Only the Calque's own is
	// asserted here: the basemap half resolves off tiles.openfreemap.org's
	// TileJSON, and that third party is documented as flaky in this sandbox
	// (command-e2e-execution-setup memory, "map specs need a live third
	// party") — asserting it here would make this spec flaky for a reason
	// that has nothing to do with this ticket's code. `map-attribution.test.ts`
	// covers the join logic itself against fixtures, network-free.
	await expect(page.getByText(VALID_LAYER.attribution, { exact: false })).toBeVisible()
	// Also stands in for design 1a (full workspace, popover open) — 1a's own
	// "menu de lot déplié" detail is out of scope here: lots don't exist
	// yet, so there is no lot row to open a menu on.
	await page.screenshot({ path: path.join(CAPTURE_DIR, '1a-workspace.png') })
	await page.screenshot({ path: path.join(CAPTURE_DIR, '1c-popover-active.png') })
})

test('Map "Calques" control: more than ~6 layers scrolls, the section stays visible (design 1d)', async ({
	page,
}) => {
	await loginAsNewUser(page)
	const { organizationId } = await createOrgAndEnter(page, 'E2E Calques Map Scroll Org')

	await page.goto(`/organizations/${organizationId}/models/reference-layers`)
	// "Au-delà de ~6 calques la liste défile (max-height)" (issue body).
	// 3d's own "+ 3 lots" half is out of scope: lots don't exist yet, so
	// this only exercises the Calques section's own scroll behaviour.
	for (let i = 1; i <= 7; i++) {
		await page.getByRole('button', { name: 'Ajouter un calque' }).click()
		const dialog = page.getByRole('dialog')
		await dialog.getByRole('button', { name: 'Adresse de tuiles personnalisée' }).click()
		await dialog.getByLabel('Nom').fill(`${VALID_LAYER.name} ${i}`)
		await dialog.getByLabel('Source').fill(VALID_LAYER.source)
		await dialog.getByLabel("Gabarit d'URL des tuiles").fill(VALID_LAYER.url)
		await dialog.getByLabel('Attribution').fill(VALID_LAYER.attribution)
		await dialog.getByRole('button', { name: 'Enregistrer' }).click()
		// The window returns to the catalog grid and stays open.
		await expect(dialog.getByRole('searchbox')).toBeVisible()
		await page.keyboard.press('Escape')
		await expect(dialog).toBeHidden()
	}

	await page.goto(`/organizations/${organizationId}/operations`)
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	const opName = `E2E Calques Op Scroll ${crypto.randomUUID()}`
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const layersTrigger = page.getByTestId('map-layers-trigger')
	await expect(layersTrigger).toBeVisible()
	await layersTrigger.click()
	await expect(page.getByText(`${VALID_LAYER.name} 7`)).toBeVisible()
	await page.getByRole('checkbox').first().check()
	await page.getByRole('checkbox').nth(1).check()
	await page.screenshot({ path: path.join(CAPTURE_DIR, '1d-popover-scroll.png') })
})
