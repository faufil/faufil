import type { Page } from '@playwright/test'

// Creates an Organization from the « Créer une organisation » dialog of the landing page, in
// two steps: name and tag, « Continuer », then the Activity (« Général » unless one is given) and
// « Créer l'Organisation ». Does not wait for the result: each spec checks what it needs.
export async function createOrganizationInDialog(
	page: Page,
	name: string,
	tag = `E2E-${crypto.randomUUID().slice(0, 8)}`,
	activity?: string,
) {
	await page.getByRole('button', { name: 'Créer une organisation' }).first().click()
	const dialog = page.getByRole('dialog')
	await dialog.getByLabel('Nom').fill(name)
	await dialog.getByLabel('Sigle').fill(tag)
	await dialog.getByRole('button', { name: 'Continuer' }).click()
	if (activity) await dialog.getByRole('radio', { name: activity }).check()
	await dialog.getByRole('button', { name: "Créer l'Organisation" }).click()
}
