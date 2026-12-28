import { expect, test } from '@playwright/test'

import { expectOperationNameInBreadcrumb } from './operation-name'
import { createOrganizationInDialog } from './organization-helpers'
import { loginAsNewUser } from './test-helpers'

// Activating an Operation used to be a four-step detour through
// Paramètres > Informations with no feedback beyond the pill's color. This
// covers both entry points the issue asks for: the header status pill's quick
// action (Préparation → Ouverte) and the Paramètres status <select>
// (Ouverte → Clôturée), asserting the confirm dialog and the toast at each
// step — and that a cancelled confirmation leaves the status untouched.
test('activates an Operation from the header, then closes it from Paramètres, both behind a confirmation', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Status Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Status Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	const header = page.locator('header').filter({ has: page.getByRole('heading', { name: opName }) })
	const statusMenuTrigger = header.getByRole('button', {
		name: /changer le statut de l'Opération$/,
	})

	// Starts PREPARING — the header pill is the quick-action trigger.
	await expect(header.getByText('Préparation')).toBeVisible()
	await statusMenuTrigger.click()

	// Cancelling leaves the status untouched — no dialog, no dropdown item stuck.
	await page.getByRole('menuitem', { name: "Ouvrir l'Opération" }).click()
	await expect(page.getByRole('alertdialog').getByText("Ouvrir l'Opération ?")).toBeVisible()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Annuler' }).click()
	await expect(page.getByRole('alertdialog')).toHaveCount(0)
	await expect(header.getByText('Préparation')).toBeVisible()

	// Confirming activates it and shows the field-side consequence, both from the
	// header quick action — no detour through Paramètres.
	await statusMenuTrigger.click()
	await page.getByRole('menuitem', { name: "Ouvrir l'Opération" }).click()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Ouvrir', exact: true }).click()
	await expect(
		page.getByText("L'Opération est ouverte : le suivi de position du terrain a démarré."),
	).toBeVisible()
	await expect(header.getByText('Ouverte')).toBeVisible()

	// From here the header quick action switches to closing — the heaviest
	// transition, confirmed via the Paramètres status <select> instead, to cover
	// the second entry point the issue asks for.
	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await settingsNav.getByRole('link', { name: 'Général' }).click()
	await page.getByRole('button', { name: 'Clôturer l’opération' }).click()
	await expect(page.getByRole('alertdialog').getByText("Clôturer l'Opération ?")).toBeVisible()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Clôturer', exact: true }).click()
	await expect(
		page.getByText("L'Opération est clôturée : le suivi de position du terrain s'est arrêté."),
	).toBeVisible()
	// The toast is also a listitem and says « clôturée », so filter on the step marker.
	await expect(page.locator('li[aria-current="step"]').filter({ hasText: 'Clôturée' })).toHaveCount(
		1,
	)
})

// Review — the Paramètres dialog used to close (and toast "changed")
// even when the underlying `operation.update` mutation failed, because it
// routed the confirm through `useEditEntityDialog`'s `onSubmit`, which
// swallows mutation errors. The fix bypasses that wrapper and calls
// `updateOperation.mutate` directly, mirroring the header's own
// OperationStatusMenu (which never had this bug): the dialog only closes on a
// *verified* success. A real network failure (aborted request, standing in
// for "any transient error" per the review) exercises this without needing a
// second, permission-mismatched account.
test('a failed status change from Paramètres leaves the confirm dialog open, shows no false success toast, and does not leak into the next save', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Status Fail Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Status Fail Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await settingsNav.getByRole('link', { name: 'Général' }).click()

	// Fails only the confirm's mutation — unrouted right after, so the
	// follow-up save below goes through for real.
	await page.route('**/trpc/operation.update*', (route) => route.abort())

	await page.getByRole('button', { name: 'Démarrer l’opération' }).click()
	await expect(page.getByRole('alertdialog').getByText("Ouvrir l'Opération ?")).toBeVisible()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Ouvrir', exact: true }).click()

	// The generic mutation-error fallback (main.tsx's MutationCache) surfaces
	// the failure; the dialog must stay open and retryable rather than closing
	// as if the change had gone through, and the "activated" toast this same
	// confirm shows on success must not appear.
	await expect(page.getByText('Une erreur est survenue. Réessayez.')).toBeVisible()
	await expect(page.getByRole('alertdialog')).toBeVisible()
	await expect(
		page.getByText("L'Opération est ouverte : le suivi de position du terrain a démarré."),
	).toHaveCount(0)

	await page.unroute('**/trpc/operation.update*')
	await page.getByRole('alertdialog').getByRole('button', { name: 'Annuler' }).click()
	await expect(page.getByRole('listitem').filter({ hasText: 'Préparation' })).toHaveAttribute(
		'aria-current',
		'step',
	)

	// The knock-on bug: a name-only save (the name saves on its own) must not
	// inherit the failed attempt's `confirmedStatus` and fire a stray "status changed"
	// toast for a save that never touched status.
	const renamedOpName = `${opName} renamed`
	await page.getByLabel('Nom').fill(renamedOpName)
	await page.getByLabel('Nom').press('Enter')
	await expectOperationNameInBreadcrumb(page, renamedOpName)
	await expect(
		page.getByText("L'Opération est ouverte : le suivi de position du terrain a démarré."),
	).toHaveCount(0)
})

// re-review — `handleFormSubmit` diverts the whole submit into the
// status confirm dialog as soon as the <select> changed, and the confirm used
// to send only `{ id, status }`, silently dropping any name edit made in the
// same submission (the server leaves an omitted field untouched, so the
// rename just vanished with no error, no toast). Covers a combined edit
// through Paramètres. The name now saves on its own before the status
// change: both must stick.
test('a combined name and status edit from Paramètres saves both, not just the status', async ({
	page,
}) => {
	await loginAsNewUser(page)
	await expect(page).toHaveURL('/')

	const orgName = `E2E Combined Edit Org ${crypto.randomUUID()}`
	await createOrganizationInDialog(page, orgName)
	await expect(page.getByText(orgName)).toBeVisible()

	const orgCard = page.locator('[data-slot="card"]').filter({ hasText: orgName })
	await orgCard.getByRole('link', { name: orgName }).click()

	const opName = `E2E Combined Edit Op ${crypto.randomUUID()}`
	await page.getByRole('button', { name: 'Créer une opération' }).first().click()
	await page.getByLabel('Nom').fill(opName)
	await page.getByRole('dialog').getByRole('button', { name: 'Créer une opération' }).click()
	await page.getByRole('link', { name: opName, exact: true }).click()
	await expect(page.getByRole('heading', { name: opName })).toBeVisible()

	await page.getByRole('link', { name: /^Paramètres$/ }).click()
	const settingsNav = page.getByRole('navigation', { name: 'Paramètres' })
	await settingsNav.getByRole('link', { name: 'Général' }).click()

	const renamedOpName = `${opName} renamed`
	await page.getByLabel('Nom').fill(renamedOpName)
	await page.getByLabel('Nom').press('Enter')
	await expectOperationNameInBreadcrumb(page, renamedOpName)
	await page.getByRole('button', { name: 'Démarrer l’opération' }).click()
	await expect(page.getByRole('alertdialog').getByText("Ouvrir l'Opération ?")).toBeVisible()
	await page.getByRole('alertdialog').getByRole('button', { name: 'Ouvrir', exact: true }).click()

	await expect(
		page.getByText("L'Opération est ouverte : le suivi de position du terrain a démarré."),
	).toBeVisible()
	await expectOperationNameInBreadcrumb(page, renamedOpName)
	await expect(page.getByLabel('Nom')).toHaveValue(renamedOpName)
	// Scoped to the Avancement steps: another list item on the page also reads « Ouverte ».
	const steps = page.getByRole('list').filter({ hasText: 'Préparation' })
	await expect(steps.getByRole('listitem').filter({ hasText: 'Ouverte' })).toHaveAttribute(
		'aria-current',
		'step',
	)
})
