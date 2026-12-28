import { type Locator, type Page, expect } from '@playwright/test'

type OperationRole = 'ADMIN' | 'EDITOR' | 'MEMBER' | 'ACTEUR' | 'OBSERVER'

// Paramètres > Participants' « Ajouter des personnes » (must already be on it).
export async function openAddPeople(page: Page): Promise<Locator> {
	await page.getByRole('button', { name: 'Ajouter des personnes' }).click()
	await expect(page.getByRole('dialog', { name: 'Ajouter des personnes' })).toBeVisible()
	// By its title's id: the name follows the view (« QR code ou lien », « Affecter … »).
	return page.locator('dialog[aria-labelledby="add-people-title"]')
}

// Invites one address to the Operation through the window, waits until its row offers
// « Renvoyer » (the invitation exists), then closes the window.
export async function inviteToOperation(page: Page, email: string, role: OperationRole) {
	const window = await openAddPeople(page)
	await window.getByLabel('Nom ou adresses e-mail').fill(email)
	await window.getByLabel('Rôle', { exact: true }).selectOption(role)
	await window.getByRole('button', { name: `Inviter ${email}` }).click()
	await expect(window.getByRole('button', { name: `Renvoyer ${email}` })).toBeVisible()
	await window.getByRole('button', { name: 'Fermer' }).click()
}
